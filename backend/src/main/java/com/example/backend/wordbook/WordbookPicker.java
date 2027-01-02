package com.example.backend.wordbook;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Random;
import java.util.Set;
import java.util.function.Function;
import java.util.function.ToIntFunction;

/**
 * 単語帳の出題の選び方(利用者の要望で、まず全部の語に色を付けられるよう、無色の語を最優先にする)。
 * 最初に、前回間違えた語({@link WordbookWord#isLastWrong})を {@link #REVIEW_RATE}(約15%)の確率で出し直す。
 * まだ一度も出していない語がある間は {@link #REVIEW_RATE_WHILE_UNSEEN}(約3%)。出し直しに当たらなければ、
 * 前回間違えた語を除いた残り(残りが無ければ前回間違えた語)から次の順で選ぶ。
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
  /** 前回間違えた語を出し直す確率(問題の出し直し {@code QuestionPicker} と揃える) */
  static final double REVIEW_RATE = 0.15;
  /** まだ一度も出していない語がある間の、出し直しの確率 */
  static final double REVIEW_RATE_WHILE_UNSEEN = 0.03;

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
    List<WordbookWord> wrong = pool.stream().filter(WordbookWord::isLastWrong).toList();
    if (!wrong.isEmpty()) {
      List<WordbookWord> others = pool.stream().filter(w -> !w.isLastWrong()).toList();
      double rate = others.stream().anyMatch(WordbookWord::isUnseen) ? REVIEW_RATE_WHILE_UNSEEN : REVIEW_RATE;
      if (others.isEmpty() || random.nextDouble() < rate) {
        return wrong.get(random.nextInt(wrong.size()));
      }
      pool = others;
    }
    return pickFrom(pool, today, random);
  }

  /** 出し直し以外の選び方(色と復習日による。クラスの説明の順) */
  private static WordbookWord pickFrom(List<WordbookWord> pool, LocalDate today, Random random) {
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

  /** 品詞ごとの意味(senses)を持たないときの {@link #distractors} */
  static List<String> distractors(WordbookWord correct, List<WordbookWord> others, int count, Random random) {
    return distractors(correct, others, count, random, w -> List.of());
  }

  /**
   * 4択の誤答。正解と同じ訳、同じ語の訳は避け、重複しない訳を count 個選ぶ。
   * 品詞が分かる語は、同じ品詞(動詞は「を〜」の有無まで)の語の訳を優先する
   * (訳の形だけで選択肢を絞れないようにする)。正解とほかの誤答に意味が重なる訳({@link #conflicts})は、
   * 足りる限り避ける。
   * @param senses 語の品詞ごとの意味。出題に使っていない意味と重なる訳も、正解が2つに読めるので避ける
   * @throws IllegalArgumentException 候補が足りないとき
   */
  static List<String> distractors(WordbookWord correct, List<WordbookWord> others, int count, Random random,
      Function<WordbookWord, List<String>> senses) {
    // 単語帳は約6,000語あり、Render の無料プラン(CPU 0.1)では出題のたびの計算が数秒になるので、
    // 正解側の値は1回だけ求め、ほかの語は安い条件(訳の有無)から順に調べる。
    // 意味の重なりは、選ぼうとした語についてだけ調べる
    String correctText = choiceText(correct.getMeaningJa());
    List<WordbookWord> candidates = others.stream()
        .filter(w -> w.getMeaningJa() != null && !w.getMeaningJa().isBlank())
        .filter(w -> !choiceText(w.getMeaningJa()).equals(correctText))
        .filter(w -> !WordForms.sameWord(w.getWord(), correct.getWord()))
        .toList();
    List<String> picked = pickMeanings(correct, candidates, count, random, senses);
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
   * 選んだ選択肢と意味が重なる訳は飛ばし、それで足りないとき(単語帳が小さいとき)だけ使う。
   */
  private static List<String> pickMeanings(WordbookWord correct, List<WordbookWord> candidates, int count,
      Random random, Function<WordbookWord, List<String>> senses) {
    String group = group(correct);
    int style = style(correct.getMeaningJa());
    // 0: 同じ品詞・同じ書き方、1: 同じ品詞・別の書き方、2: ほかの品詞・同じ書き方、3: ほかの品詞・別の書き方
    // 重複の確認は対応表で行う(リストの contains だと語数の2乗の時間がかかる)
    List<Map<String, WordbookWord>> tiers = List.of(new LinkedHashMap<>(), new LinkedHashMap<>(),
        new LinkedHashMap<>(), new LinkedHashMap<>());
    for (WordbookWord w : candidates) {
      boolean sameGroup = group != null && group.equals(group(w));
      boolean sameStyle = style == style(w.getMeaningJa());
      tiers.get((sameGroup ? 0 : 2) + (sameStyle ? 0 : 1)).putIfAbsent(choiceText(w.getMeaningJa()), w);
    }
    List<String> picked = new ArrayList<>();
    List<ChoiceKeys> chosen = new ArrayList<>(List.of(ChoiceKeys.of(correct, senses)));
    Set<String> overlapping = new LinkedHashSet<>();
    for (Map<String, WordbookWord> tier : tiers) {
      List<String> texts = new ArrayList<>(tier.keySet());
      Collections.shuffle(texts, random);
      for (String text : texts) {
        if (picked.size() >= count) {
          break;
        }
        if (picked.contains(text)) {
          continue;
        }
        ChoiceKeys keys = ChoiceKeys.of(tier.get(text), senses);
        if (chosen.stream().anyMatch(keys::conflictsWith)) {
          overlapping.add(text);
        } else {
          picked.add(text);
          chosen.add(keys);
        }
      }
    }
    for (String text : overlapping) {
      if (picked.size() >= count) {
        break;
      }
      if (!picked.contains(text)) {
        picked.add(text);
      }
    }
    return List.copyOf(picked);
  }

  /**
   * 1つの選択肢の意味のまとまり。
   *
   * @param shown 選択肢に出す訳の言い方
   * @param all   出す訳に、その語のほかの意味を足したもの
   */
  private record ChoiceKeys(Set<String> shown, Set<String> all) {

    static ChoiceKeys of(WordbookWord w, Function<WordbookWord, List<String>> senses) {
      Set<String> shown = meaningKeys(w.getMeaningJa());
      Set<String> all = new HashSet<>(shown);
      senses.apply(w).forEach(sense -> all.addAll(meaningKeys(sense)));
      return new ChoiceKeys(shown, all);
    }

    /** どちらかの出す訳が、もう一方の語の意味と重なる */
    boolean conflictsWith(ChoiceKeys other) {
      return conflicts(shown, other.all) || conflicts(all, other.shown);
    }
  }

  private static final java.util.regex.Pattern ENGLISH_PARENTHESIS =
      java.util.regex.Pattern.compile("[(（][^)）]*[A-Za-z][^)）]*[)）]");
  private static final java.util.regex.Pattern REPEATED_COMMA = java.util.regex.Pattern.compile("、{2,}");
  private static final java.util.regex.Pattern EDGE_COMMA = java.util.regex.Pattern.compile("^、|、$");
  private static final java.util.regex.Pattern SPACES = java.util.regex.Pattern.compile("\\s{2,}");
  private static final java.util.regex.Pattern PARENTHESIS = java.util.regex.Pattern.compile("[(（]([^)）]*)[)）]");
  private static final java.util.regex.Pattern ANY_PARENTHESIS = java.util.regex.Pattern.compile("[(（].*?[)）]");
  private static final java.util.regex.Pattern WAVE = java.util.regex.Pattern.compile("[〜～]");
  private static final java.util.regex.Pattern KANJI = java.util.regex.Pattern.compile("[一-鿿々]");
  private static final java.util.regex.Pattern KANJI_PAIR = java.util.regex.Pattern.compile("[一-鿿々]{2}");
  private static final java.util.regex.Pattern KATAKANA_WORD = java.util.regex.Pattern.compile("[ァ-ヶー]{4}");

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

  /** 2つの訳を同時に選択肢に出すと、正解が2つに読めるか */
  static boolean overlaps(String a, String b) {
    return conflicts(meaningKeys(a), meaningKeys(b));
  }

  /**
   * 「、」区切りの言い方どうしが重なるか。同じ言い方、片方がもう片方を含む言い方(「キャスター」と
   * 「男性キャスター」のような上位の語と下位の語。1文字なら漢字だけ)、同じ漢字2文字の語を含む言い方、
   * 同じカタカナ4文字以上を含む言い方(「ニュースキャスター」と「男性キャスター」)のどれか。
   * 重ならない語を重なると見ても、同梱語は約6,000語あるので誤答は足りる。
   */
  private static boolean conflicts(Set<String> a, Set<String> b) {
    for (String x : a) {
      for (String y : b) {
        String shorter = x.length() <= y.length() ? x : y;
        String longer = shorter.equals(x) ? y : x;
        if (longer.equals(shorter)
            || ((shorter.length() >= 2 || KANJI.matcher(shorter).matches()) && longer.contains(shorter))
            || sharesPart(shorter, longer, KANJI_PAIR, 2)
            || sharesPart(shorter, longer, KATAKANA_WORD, 4)) {
          return true;
        }
      }
    }
    return false;
  }

  /** 2つの言い方が、word の形に合う length 文字の並びを両方に含むか */
  private static boolean sharesPart(String a, String b, java.util.regex.Pattern word, int length) {
    for (int i = 0; i + length <= a.length(); i++) {
      String part = a.substring(i, i + length);
      if (word.matcher(part).matches() && b.contains(part)) {
        return true;
      }
    }
    return false;
  }

  /** 訳の言い方の一覧。かっこ書き・「〜」・先頭の「を」「に」を除く */
  private static Set<String> meaningKeys(String meaning) {
    Set<String> keys = new HashSet<>();
    if (meaning == null) {
      return keys;
    }
    for (String part : ANY_PARENTHESIS.matcher(meaning).replaceAll("").split("、")) {
      String key = WAVE.matcher(part).replaceAll("").trim();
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
