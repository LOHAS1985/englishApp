package com.example.backend.wordbook;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.List;
import java.util.Random;
import java.util.Set;
import java.util.function.ToIntFunction;

/**
 * 単語帳の出題の選び方(利用者の要望で、まず全部の語に色を付けられるよう、無色の語を最優先にする)。
 * <ol>
 * <li>無色の語(色をまだ決めていない語)と、復習日が来た色付きの語の両方があれば、{@link #UNCOLORED_RATE}(9割)の確率で
 *     無色の語、残りで復習日が来た語を出す(無色だけにすると、間違えた語の復習が何週間も止まるため1割は残す)。
 *     無色の語の中では、まだ一度も出していない語(一様に選ぶ)を先に、無ければ出したのに色を付けていない語を、
 *     最後に出したのが古い順に出す</li>
 * <li>片方しか無ければ、その方から出す(復習日が来た語は色の重みで選ぶ)</li>
 * <li>残りのまだ出していない語(色付き)。色の重みで選ぶ</li>
 * <li>どれも無いとき、次の復習日がまだ先の語を色の重みで選ぶ</li>
 * </ol>
 * 色は利用者が付ける(正解しても自動では付けない。間違えた語だけは WordbookWord.recordAnswer が赤にする)。
 * ホームに戻るまでに出した語(exclude)は出さない。
 */
final class WordbookPicker {

  /** ホームに戻るまでに、出せる語をすべて出したとき(画面の shared/sessionSeen.ts の文言と揃える) */
  static final String ALL_SHOWN_MESSAGE =
      "この形式の問題は、ホームに戻るまでにすべて出しました。ホームに戻ると、また出題できます。";

  /** 無色の語と、復習日が来た色付きの語の両方があるとき、無色の語を出す確率 */
  static final double UNCOLORED_RATE = 0.9;

  private WordbookPicker() {
  }

  /**
   * @param exclude ホームに戻るまでに出した語の ID(画面が送る)。利用者の要望で、これらは出し直さない
   * @param today   今日の日付(日本時間)。復習日が来ているかの判定に使う
   * @throws IllegalArgumentException 出題できる語が1つも無いとき
   */
  static WordbookWord pick(List<WordbookWord> candidates, Set<Long> exclude, LocalDate today, Random random) {
    if (candidates.isEmpty()) {
      throw new IllegalArgumentException("出題できる単語がありません");
    }
    List<WordbookWord> pool = candidates.stream().filter(w -> !exclude.contains(w.getId())).toList();
    if (pool.isEmpty()) {
      throw new IllegalArgumentException(ALL_SHOWN_MESSAGE);
    }
    List<WordbookWord> uncolored = pool.stream().filter(w -> w.getColor() == WordbookColor.NONE).toList();
    List<WordbookWord> dueColored = pool.stream()
        .filter(w -> w.getColor() != WordbookColor.NONE && w.isDue(today)).toList();
    List<WordbookWord> unseen = pool.stream().filter(WordbookWord::isUnseen).toList();

    if (!uncolored.isEmpty() && (dueColored.isEmpty() || random.nextDouble() < UNCOLORED_RATE)) {
      return pickUncolored(uncolored, random);
    }
    if (!dueColored.isEmpty()) {
      return weighted(dueColored, w -> w.getColor().dueWeight(), random);
    }
    if (!unseen.isEmpty()) {
      return weighted(unseen, w -> w.getColor().newWeight(), random);
    }
    return weighted(pool, w -> w.getColor().weight(), random);
  }

  /**
   * 無色の語から1つ。まだ一度も出していない語があれば一様に選び(色で重みを付けない。どれも無色のため)、
   * 無ければ、最後に出したのが一番古い語(色を付けないまま一番長く空いている語)
   */
  static WordbookWord pickUncolored(List<WordbookWord> uncolored, Random random) {
    List<WordbookWord> never = uncolored.stream().filter(WordbookWord::isUnseen).toList();
    if (!never.isEmpty()) {
      return never.get(random.nextInt(never.size()));
    }
    return uncolored.stream()
        .min(Comparator.comparing(WordbookWord::getLastAskedAt, Comparator.nullsFirst(Comparator.naturalOrder())))
        .orElseThrow();
  }

  private static WordbookWord weighted(List<WordbookWord> words, ToIntFunction<WordbookWord> weight, Random random) {
    int total = words.stream().mapToInt(weight).sum();
    int roll = random.nextInt(total);
    for (WordbookWord word : words) {
      roll -= weight.applyAsInt(word);
      if (roll < 0) {
        return word;
      }
    }
    return words.get(words.size() - 1);
  }

  /**
   * 4択の誤答。正解と同じ訳、同じ語の訳は避け、重複しない訳を count 個選ぶ。
   * 品詞が分かる語は、同じ品詞(動詞は「を〜」の有無まで)の語の訳を優先する
   * (訳の形だけで選択肢を絞れないようにする)。正解と訳の一部が重なる語(類義語)の訳は、足りる限り避ける。
   * @throws IllegalArgumentException 候補が足りないとき
   */
  static List<String> distractors(WordbookWord correct, List<WordbookWord> others, int count, Random random) {
    // 単語帳は約6,000語あり、Render の無料プラン(CPU 0.1)では出題のたびの計算が数秒になるので、
    // 正解側の値は1回だけ求め、ほかの語は安い条件(訳の有無)から順に調べる
    String correctText = choiceText(correct.getMeaningJa());
    java.util.Set<String> correctKeys = meaningKeys(correct.getMeaningJa());
    List<WordbookWord> candidates = others.stream()
        .filter(w -> w.getMeaningJa() != null && !w.getMeaningJa().isBlank())
        .filter(w -> !choiceText(w.getMeaningJa()).equals(correctText))
        .filter(w -> !WordForms.sameWord(w.getWord(), correct.getWord()))
        .toList();
    // 類義語の訳を避けた候補だけで足りればそれを使い、足りなければ(単語帳が小さいとき)重なりを許す
    List<WordbookWord> distinctMeaning = candidates.stream()
        .filter(w -> java.util.Collections.disjoint(meaningKeys(w.getMeaningJa()), correctKeys)).toList();
    List<String> picked = pickMeanings(correct, distinctMeaning, count, random);
    if (picked.size() < count) {
      picked = pickMeanings(correct, candidates, count, random);
    }
    if (picked.size() < count) {
      throw new IllegalArgumentException("4択の選択肢に必要な単語が足りません");
    }
    return picked;
  }

  /**
   * 同じ品詞で、かっこ書きの有無・種類も同じ語の訳を先に、次に同じ品詞の別の書き方の訳、
   * その次にほかの品詞の訳の順に、重複なしで count 個まで選ぶ。
   * かっこ書き(例:「を(on で)〜に倣って作る」)は正解にも誤答にも同じ割合で入れ、
   * 見た目だけで正解を当てられないようにする(登録した語の訳は Gemini が書き、同梱語と書き方が違うため)。
   */
  private static List<String> pickMeanings(WordbookWord correct, List<WordbookWord> candidates, int count,
      Random random) {
    String group = group(correct);
    int style = style(correct.getMeaningJa());
    // 0: 同じ品詞・同じ書き方、1: 同じ品詞・別の書き方、2: ほかの品詞・同じ書き方、3: ほかの品詞・別の書き方
    // 重複の確認は集合で行う(リストの contains だと語数の2乗の時間がかかる)
    List<java.util.Set<String>> tiers = List.of(new java.util.LinkedHashSet<>(), new java.util.LinkedHashSet<>(),
        new java.util.LinkedHashSet<>(), new java.util.LinkedHashSet<>());
    for (WordbookWord w : candidates) {
      boolean sameGroup = group != null && group.equals(group(w));
      boolean sameStyle = style == style(w.getMeaningJa());
      tiers.get((sameGroup ? 0 : 2) + (sameStyle ? 0 : 1)).add(choiceText(w.getMeaningJa()));
    }
    List<String> picked = new ArrayList<>();
    for (java.util.Set<String> set : tiers) {
      List<String> tier = new ArrayList<>(set);
      Collections.shuffle(tier, random);
      for (String meaning : tier) {
        if (picked.size() >= count) {
          break;
        }
        if (!picked.contains(meaning)) {
          picked.add(meaning);
        }
      }
    }
    return List.copyOf(picked);
  }

  private static final java.util.regex.Pattern ENGLISH_PARENTHESIS =
      java.util.regex.Pattern.compile("[(（][^)）]*[A-Za-z][^)）]*[)）]");
  private static final java.util.regex.Pattern REPEATED_COMMA = java.util.regex.Pattern.compile("、{2,}");
  private static final java.util.regex.Pattern EDGE_COMMA = java.util.regex.Pattern.compile("^、|、$");
  private static final java.util.regex.Pattern SPACES = java.util.regex.Pattern.compile("\\s{2,}");
  private static final java.util.regex.Pattern PARENTHESIS = java.util.regex.Pattern.compile("[(（]([^)）]*)[)）]");
  private static final java.util.regex.Pattern ANY_PARENTHESIS = java.util.regex.Pattern.compile("[(（].*?[)）]");

  /**
   * 4択の選択肢に出す訳。英字を含むかっこ書き(例:「（spectacles で）眼鏡」「(rely on で)」)を外す。
   * かっこ書きに見出し語の綴りが入っていると、英単語と見比べるだけで正解が分かってしまうため。
   * 正解・誤答の両方から同じように外す。外した残りが空になる訳は元のまま返す。
   * 解答後の画面には、かっこ書きを含む元の訳(meaningJa)を出す。
   */
  public static String choiceText(String meaning) {
    if (meaning == null) {
      return null;
    }
    if (meaning.indexOf('(') < 0 && meaning.indexOf('（') < 0) {
      return meaning;
    }
    String text = ENGLISH_PARENTHESIS.matcher(meaning).replaceAll("");
    text = REPEATED_COMMA.matcher(text).replaceAll("、");
    text = EDGE_COMMA.matcher(text).replaceAll("");
    text = SPACES.matcher(text).replaceAll(" ").trim();
    return text.isEmpty() ? meaning : text;
  }

  /** 訳の書き方の種類。0: かっこ書きなし、1: 日本語だけのかっこ書き(例:「(法律)を制定する」)、2: 英字を含むかっこ書き(例:「(on で)」) */
  static int style(String meaning) {
    if (meaning == null) {
      return 0;
    }
    java.util.regex.Matcher m = PARENTHESIS.matcher(meaning);
    int style = 0;
    while (m.find()) {
      style = Math.max(style, m.group(1).chars().anyMatch(c -> c < 128 && Character.isLetter(c)) ? 2 : 1);
    }
    return style;
  }

  /** 誤答を選ぶときの品詞のまとまり。品詞が分からない語は null。動詞は、訳が「を」で始まる語(他動詞)と分ける */
  static String group(WordbookWord w) {
    if (w.getPos() == null) {
      return null;
    }
    boolean transitive = "v".equals(w.getPos()) && w.getMeaningJa() != null && w.getMeaningJa().startsWith("を");
    return transitive ? "v:を" : w.getPos();
  }

  /** 2つの訳が、同じ意味の言い方を含むか(「、」区切りの言い方のどれかが、先頭の「を」「に」を除いて一致する) */
  static boolean overlaps(String a, String b) {
    java.util.Set<String> keys = meaningKeys(a);
    for (String key : meaningKeys(b)) {
      if (keys.contains(key)) {
        return true;
      }
    }
    return false;
  }

  private static java.util.Set<String> meaningKeys(String meaning) {
    java.util.Set<String> keys = new java.util.HashSet<>();
    if (meaning == null) {
      return keys;
    }
    for (String part : meaning.split("、")) {
      String key = ANY_PARENTHESIS.matcher(part).replaceAll("").trim();
      if (key.startsWith("を") || key.startsWith("に")) {
        key = key.substring(1);
      }
      if (!key.isEmpty()) {
        keys.add(key);
      }
    }
    return keys;
  }
}
