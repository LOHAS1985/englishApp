package com.example.backend.wordbook;

import com.example.backend.wordbook.WordbookWord.Source;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.json.JsonMapper;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Random;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class WordbookPickerTests {

  private static final LocalDateTime NOW = LocalDateTime.of(2026, 11, 14, 8, 0);
  private static final LocalDate TODAY = NOW.toLocalDate();

  private static WordbookWord word(long id, String text, WordbookColor color, String meaningJa) {
    WordbookWord w = new WordbookWord(1L, text, Source.MANUAL, NOW);
    w.setColor(color, NOW);
    w.editMeaning(meaningJa, NOW);
    try {
      var field = WordbookWord.class.getDeclaredField("id");
      field.setAccessible(true);
      field.set(w, id);
    } catch (ReflectiveOperationException e) {
      throw new IllegalStateException(e);
    }
    return w;
  }

  /** 出題済みで、復習日が今日から daysUntilDue 日後の語(0 以下なら復習日が来ている) */
  private static WordbookWord asked(long id, String text, WordbookColor color, int daysUntilDue) {
    WordbookWord w = word(id, text, color, "訳" + id);
    // 3日後が復習日になる「正解」を、daysUntilDue に合わせた日に解いたことにする
    w.recordAnswer(true, NOW.plusDays(daysUntilDue - WordbookWord.INTERVAL_DAYS[1]));
    return w;
  }

  private static int[] countPicks(List<WordbookWord> words, int times, long seed) {
    Random random = new Random(seed);
    int[] counts = new int[words.size() + 1];
    for (int i = 0; i < times; i++) {
      counts[WordbookPicker.pick(words, Set.of(), TODAY, random).getId().intValue()]++;
    }
    return counts;
  }

  /** 出題済みの語。最後に出したのは daysAgo 日前で、そのとき正解した(復習日はまだ先) */
  private static WordbookWord answeredDaysAgo(long id, String text, WordbookColor color, int daysAgo) {
    WordbookWord w = word(id, text, color, "訳" + id);
    w.recordAnswer(true, NOW.minusDays(daysAgo));
    return w;
  }

  @Test
  void uncoloredWordsAreChosenNinetyPercentWhileColoredWordsAreDue() {
    List<WordbookWord> words = List.of(
        asked(1, "due", WordbookColor.RED, 0), // 復習日が来ている(間違えて赤になった語)
        word(2, "fresh", WordbookColor.NONE, "新")); // 色を決めていない語
    int[] counts = countPicks(words, 10_000, 8);
    // 無色が9割、復習日が来た語が1割(復習が止まらないように)
    assertThat(counts[2]).isBetween(8800, 9200);
    assertThat(counts[1]).isBetween(800, 1200);
  }

  /** 前回間違えた語(赤になり、段階は 0) */
  private static WordbookWord missed(long id, String text) {
    WordbookWord w = word(id, text, WordbookColor.NONE, "訳" + id);
    w.recordAnswer(false, NOW.minusDays(1));
    return w;
  }

  @Test
  void missedWordsComeBackThreePercentWhileUnseenWordsRemain() {
    List<WordbookWord> words = List.of(missed(1, "missed"), word(2, "fresh", WordbookColor.NONE, "新"));
    int[] counts = countPicks(words, 10_000, 5);
    assertThat(counts[1]).isBetween(200, 420);
  }

  @Test
  void missedWordsComeBackFifteenPercentOnceEveryWordIsSeen() {
    List<WordbookWord> words = List.of(missed(1, "missed"), answeredDaysAgo(2, "seen", WordbookColor.BLUE, 1));
    int[] counts = countPicks(words, 10_000, 5);
    assertThat(counts[1]).isBetween(1350, 1650);
  }

  @Test
  void missedWordsAreChosenWhenNothingElseIsLeft() {
    assertThat(countPicks(List.of(missed(1, "missed")), 20, 5)[1]).isEqualTo(20);
  }

  @Test
  void onlyUncoloredWordsAreChosenWhenNothingIsDue() {
    List<WordbookWord> words = List.of(
        word(1, "fresh", WordbookColor.NONE, "新"),
        word(2, "colored", WordbookColor.BLUE, "青"), // 色付きの新規は無色の後
        answeredDaysAgo(3, "later", WordbookColor.YELLOW, 1)); // 復習日はまだ先
    assertThat(countPicks(words, 500, 3)[1]).isEqualTo(500);
  }

  @Test
  void answeredButUncoloredWordsComeBackUntilTheyAreColored() {
    // 正解しても色は付かないので、無色のまま。色を付けるまで優先して出す
    WordbookWord answered = answeredDaysAgo(1, "answered", WordbookColor.NONE, 1);
    assertThat(answered.getColor()).as("正解しても自動で色は付けない").isEqualTo(WordbookColor.NONE);
    List<WordbookWord> words = List.of(answered, word(2, "colored", WordbookColor.BLUE, "青"));
    assertThat(countPicks(words, 500, 4)[1]).isEqualTo(500);
  }

  @Test
  void neverAskedUncoloredWordsComeBeforeAnsweredOnesAndOldestAnsweredFirst() {
    List<WordbookWord> words = List.of(
        answeredDaysAgo(1, "recent", WordbookColor.NONE, 1),
        answeredDaysAgo(2, "old", WordbookColor.NONE, 5),
        word(3, "fresh", WordbookColor.NONE, "新"));
    Random random = new Random(5);
    assertThat(WordbookPicker.pick(words, Set.of(), TODAY, random).getId()).isEqualTo(3L);
    // まだ出していない語が無ければ、最後に出したのが古い語から
    assertThat(WordbookPicker.pick(words, Set.of(3L), TODAY, random).getId()).isEqualTo(2L);
    assertThat(WordbookPicker.pick(words, Set.of(3L, 2L), TODAY, random).getId()).isEqualTo(1L);
  }

  @Test
  void whenNoUncoloredWordIsLeftDueWordsComeBeforeColoredNewWords() {
    List<WordbookWord> words = List.of(
        asked(1, "due", WordbookColor.RED, 0),
        word(2, "colored", WordbookColor.BLUE, "青"));
    assertThat(countPicks(words, 500, 6)[1]).isEqualTo(500);
  }

  @Test
  void redWordsAreChosenMoreOftenAmongDueWords() {
    List<WordbookWord> words = List.of(
        asked(1, "red", WordbookColor.RED, 0),
        asked(2, "yellow", WordbookColor.YELLOW, 0),
        asked(3, "blue", WordbookColor.BLUE, 0));
    int[] counts = countPicks(words, 14_000, 11);
    // 重みは 赤4・黄2・青1 なので 4/7・2/7・1/7
    assertThat(counts[1]).isBetween(7700, 8300);
    assertThat(counts[2]).isBetween(3750, 4250);
    assertThat(counts[3]).isBetween(1800, 2200);
  }

  @Test
  void whenNothingIsDueOrNewScheduledWordsAreChosenByColorWeight() {
    List<WordbookWord> words = List.of(
        answeredDaysAgo(1, "red", WordbookColor.RED, 1),
        answeredDaysAgo(2, "blue", WordbookColor.BLUE, 1));
    int[] counts = countPicks(words, 12_000, 5);
    // 重みは 赤5・青1
    assertThat(counts[1]).isBetween(9700, 10300);
    assertThat(counts[2]).isBetween(1700, 2300);
  }

  @Test
  void inOneSessionUncoloredWordsComeFirstAndNoWordRepeats() {
    List<WordbookWord> words = List.of(
        word(1, "a", WordbookColor.NONE, "あ"),
        word(2, "b", WordbookColor.NONE, "い"),
        word(3, "c", WordbookColor.NONE, "う"),
        word(4, "d", WordbookColor.BLUE, "え"));
    Random random = new Random(9);
    Set<Long> shown = new java.util.HashSet<>();
    for (int i = 0; i < words.size(); i++) {
      WordbookWord picked = WordbookPicker.pick(words, shown, TODAY, random);
      assertThat(shown).doesNotContain(picked.getId());
      if (i < 3) {
        assertThat(picked.getColor()).as("無色の3語を先に出す").isEqualTo(WordbookColor.NONE);
      }
      shown.add(picked.getId());
      picked.recordAnswer(true, NOW);
    }
    assertThat(shown).hasSize(4);
  }

  @Test
  void wordsShownBeforeReturningHomeAreNeverShownAgain() {
    List<WordbookWord> words = List.of(
        word(1, "a", WordbookColor.RED, "あ"),
        word(2, "b", WordbookColor.RED, "い"));
    Random random = new Random(1);
    for (int i = 0; i < 50; i++) {
      assertThat(WordbookPicker.pick(words, Set.of(1L), TODAY, random).getId()).isEqualTo(2L);
    }
    // 全部出したら、出し直さずに知らせる(ホームに戻ると、また出せる)
    assertThatThrownBy(() -> WordbookPicker.pick(words, Set.of(1L, 2L), TODAY, random))
        .isInstanceOf(IllegalArgumentException.class).hasMessageContaining("ホームに戻る");
  }

  @Test
  void emptyCandidatesFail() {
    assertThatThrownBy(() -> WordbookPicker.pick(List.of(), Set.of(), TODAY, new Random(1)))
        .isInstanceOf(IllegalArgumentException.class);
  }

  @Test
  void distractorsAreDistinctAndNeverTheCorrectMeaningOrSameWord() {
    WordbookWord correct = word(1, "run", WordbookColor.NONE, "走る");
    List<WordbookWord> pool = List.of(
        correct,
        word(2, "ran", WordbookColor.NONE, "走った"),
        word(3, "bank", WordbookColor.NONE, "走る"),
        word(4, "p", WordbookColor.NONE, "ア"),
        word(5, "q", WordbookColor.NONE, "イ"),
        word(6, "r", WordbookColor.NONE, "ウ"));

    List<String> wrong = WordbookPicker.distractors(correct, pool, 3, new Random(7));

    // 同じ語の変化形(ran)と、正解と同じ訳(bank)は誤答にしない
    assertThat(wrong).containsExactlyInAnyOrder("ア", "イ", "ウ");
  }

  @Test
  void choicesNeverContainOneAnother() {
    // 利用者の指摘: 「キャスター」と「男性キャスター」のように、片方がもう片方を含む選択肢を並べない
    WordbookWord correct = word(1, "anchorman", WordbookColor.NONE, "（ニュース番組の）男性キャスター");
    List<WordbookWord> pool = List.of(
        correct,
        word(2, "anchorperson", WordbookColor.NONE, "（ニュース番組の）キャスター"),
        word(3, "newscaster", WordbookColor.NONE, "ニュースキャスター"),
        word(4, "p", WordbookColor.NONE, "鳥"),
        word(5, "q", WordbookColor.NONE, "水鳥"), // 誤答どうしでも含む形は並べない
        word(6, "r", WordbookColor.NONE, "偏見"),
        word(7, "s", WordbookColor.NONE, "倉庫"));
    for (long seed = 0; seed < 50; seed++) {
      List<String> wrong = WordbookPicker.distractors(correct, pool, 3, new Random(seed));
      assertThat(wrong).contains("偏見", "倉庫").containsAnyOf("鳥", "水鳥")
          .doesNotContain("（ニュース番組の）キャスター", "ニュースキャスター");
    }
  }

  @Test
  void sharedKatakanaHeadCountsAsOverlap() {
    assertThat(WordbookPicker.overlaps("ニュースキャスター", "（ニュース番組の）男性キャスター")).isTrue();
    assertThat(WordbookPicker.overlaps("コーヒー", "コート")).isFalse();
  }

  @Test
  void choicesAvoidOtherMeaningsOfTheAskedWord() {
    // 出題に使っていない意味(senses)の訳を誤答にすると、正解が2つになる
    WordbookWord correct = word(1, "anchor", WordbookColor.NONE, "錨");
    List<WordbookWord> pool = List.of(correct,
        word(2, "host", WordbookColor.NONE, "司会者"),
        word(3, "p", WordbookColor.NONE, "偏見"),
        word(4, "q", WordbookColor.NONE, "倉庫"),
        word(5, "r", WordbookColor.NONE, "植物"));
    for (long seed = 0; seed < 30; seed++) {
      assertThat(WordbookPicker.distractors(correct, pool, 3, new Random(seed),
          w -> w == correct ? List.of("錨、司会者") : List.of()))
          .containsExactlyInAnyOrder("偏見", "倉庫", "植物");
    }
  }

  @Test
  void bundledWordsNeverGetOverlappingChoices() {
    BundledWordBank bank = new BundledWordBank(JsonMapper.builder().build());
    List<WordbookWord> words = new java.util.ArrayList<>();
    for (BundledWordBank.BundledWord b : bank.all()) {
      words.add(withPos(words.size() + 1, b.word(), b.pos(), b.meaningJa()));
    }
    java.util.function.Function<WordbookWord, List<String>> senses =
        w -> bank.sensesOf(null, w.getWord()).stream().map(BundledWordBank.Sense::meaningJa).toList();
    Random random = new Random(1);
    // 全語だと時間がかかるので間引いて調べる(指摘のあった anchorman の組は必ず調べる)
    for (int i = 0; i < words.size(); i++) {
      WordbookWord target = words.get(i);
      if (i % 25 != 0 && !target.getWord().startsWith("anchor")) {
        continue;
      }
      List<String> choices = new java.util.ArrayList<>(
          WordbookPicker.distractors(target, words, 3, random, senses));
      choices.add(WordbookPicker.choiceText(target.getMeaningJa()));
      for (int a = 0; a < choices.size(); a++) {
        for (int b = a + 1; b < choices.size(); b++) {
          assertThat(WordbookPicker.overlaps(choices.get(a), choices.get(b)))
              .as("%s: %s", target.getWord(), choices)
              .isFalse();
        }
      }
    }
  }

  @Test
  void distractorsFailWhenTooFewMeanings() {
    WordbookWord correct = word(1, "run", WordbookColor.NONE, "走る");
    assertThatThrownBy(() -> WordbookPicker.distractors(correct, List.of(correct), 3, new Random(1)))
        .isInstanceOf(IllegalArgumentException.class);
  }

  private static WordbookWord withPos(long id, String text, String pos, String meaningJa) {
    WordbookWord w = word(id, text, WordbookColor.NONE, meaningJa);
    try {
      var field = WordbookWord.class.getDeclaredField("pos");
      field.setAccessible(true);
      field.set(w, pos);
    } catch (ReflectiveOperationException e) {
      throw new IllegalStateException(e);
    }
    return w;
  }

  @Test
  void distractorsPreferTheSamePartOfSpeech() {
    WordbookWord correct = withPos(1, "abolish", "v", "を廃止する");
    List<WordbookWord> pool = List.of(
        correct,
        withPos(2, "abandon", "v", "を捨てる"),
        withPos(3, "boost", "v", "を押し上げる"),
        withPos(4, "curb", "v", "を抑制する"),
        withPos(5, "abundant", "adj", "豊富な"),
        withPos(6, "adequate", "adj", "十分な"),
        withPos(7, "backlog", "n", "未処理分"),
        withPos(8, "bias", "n", "偏見"));

    for (long seed = 0; seed < 30; seed++) {
      // 他動詞の「を〜」の語が3つあるので、誤答は全部「を〜」になる(訳の形だけで正解を選べない)
      assertThat(WordbookPicker.distractors(correct, pool, 3, new Random(seed)))
          .containsExactlyInAnyOrder("を捨てる", "を押し上げる", "を抑制する");
    }
  }

  @Test
  void distractorsMatchTheParenthesisStyleOfTheCorrectMeaning() {
    // 正解だけ、または誤答だけに「(on で)」のようなかっこ書きが入ると、書き方だけで正解を当てられる
    WordbookWord correct = withPos(1, "model", "v", "を(on で)〜に倣って作る");
    List<WordbookWord> pool = List.of(
        correct,
        withPos(2, "enact", "v", "(法律)を制定する"),
        withPos(3, "base", "v", "を(on に)基づかせる"),
        withPos(4, "found", "v", "を(on に)基礎づける"),
        withPos(5, "pattern", "v", "を(after で)模倣する"),
        withPos(6, "abandon", "v", "を捨てる"),
        withPos(7, "boost", "v", "を押し上げる"),
        withPos(8, "curb", "v", "を抑制する"));
    for (long seed = 0; seed < 30; seed++) {
      assertThat(WordbookPicker.distractors(correct, pool, 3, new Random(seed)))
          // 選択肢では英字のかっこ書きを外して出す(choiceText)
          .containsExactlyInAnyOrder("を基づかせる", "を基礎づける", "を模倣する");
    }
    // かっこ書きの無い正解には、かっこ書きの無い誤答だけを付ける
    WordbookWord plain = withPos(9, "abolish", "v", "を廃止する");
    List<WordbookWord> pool2 = new java.util.ArrayList<>(pool);
    pool2.add(plain);
    for (long seed = 0; seed < 30; seed++) {
      assertThat(WordbookPicker.distractors(plain, pool2, 3, new Random(seed)))
          .containsExactlyInAnyOrder("を捨てる", "を押し上げる", "を抑制する");
    }
  }

  @Test
  void choiceTextDropsParenthesesThatShowTheEnglishWord() {
    // 「（spectacles で）」のように見出し語の綴りが見えると、英単語と見比べるだけで正解が分かる
    assertThat(WordbookPicker.choiceText("光景、見もの、（spectacles で）眼鏡")).isEqualTo("光景、見もの、眼鏡");
    assertThat(WordbookPicker.choiceText("(rely on で)に頼る、を当てにする")).isEqualTo("に頼る、を当てにする");
    assertThat(WordbookPicker.choiceText("（troops で）軍隊、部隊、群れ")).isEqualTo("軍隊、部隊、群れ");
    assertThat(WordbookPicker.choiceText("もし～ならば、～という条件で（providing that も同じ）"))
        .isEqualTo("もし～ならば、～という条件で");
    // 日本語だけのかっこ書きと、かっこの外の英字(ATM・X線)は残す
    assertThat(WordbookPicker.choiceText("(法律)を制定する")).isEqualTo("(法律)を制定する");
    assertThat(WordbookPicker.choiceText("現金自動預け払い機、ATM")).isEqualTo("現金自動預け払い機、ATM");
    assertThat(WordbookPicker.choiceText("(of で)")).isEqualTo("(of で)");
  }

  @Test
  void distractorsNeverShowTheSameTextAsTheCorrectChoice() {
    WordbookWord correct = withPos(1, "troop", "n", "（troops で）軍隊");
    List<WordbookWord> pool = List.of(correct,
        withPos(2, "army", "n", "軍隊"),
        withPos(3, "apple", "n", "りんご"),
        withPos(4, "desk", "n", "机"),
        withPos(5, "pen", "n", "ペン"));
    for (long seed = 0; seed < 20; seed++) {
      assertThat(WordbookPicker.distractors(correct, pool, 3, new Random(seed)))
          .containsExactlyInAnyOrder("りんご", "机", "ペン");
    }
  }

  @Test
  void parenthesisStyleIsTold() {
    assertThat(WordbookPicker.style("を捨てる")).isZero();
    assertThat(WordbookPicker.style("(法律)を制定する")).isEqualTo(1);
    assertThat(WordbookPicker.style("を(on で)〜に倣って作る")).isEqualTo(2);
  }

  @Test
  void distractorsFillFromOtherPartsOfSpeechWhenTheSameOnesRunOut() {
    WordbookWord correct = withPos(1, "abolish", "v", "を廃止する");
    List<WordbookWord> pool = List.of(
        correct,
        withPos(2, "abandon", "v", "を捨てる"),
        withPos(5, "abundant", "adj", "豊富な"),
        withPos(7, "backlog", "n", "未処理分"));

    List<String> wrong = WordbookPicker.distractors(correct, pool, 3, new Random(3));

    assertThat(wrong).containsExactlyInAnyOrder("を捨てる", "豊富な", "未処理分");
  }

  @Test
  void wordsWithoutAPartOfSpeechUseAnyDistractor() {
    WordbookWord correct = word(1, "mine", WordbookColor.NONE, "私の");
    List<WordbookWord> pool = List.of(
        correct,
        withPos(2, "a", "v", "を捨てる"),
        withPos(3, "b", "adj", "豊富な"),
        withPos(4, "c", "n", "偏見"));

    assertThat(WordbookPicker.distractors(correct, pool, 3, new Random(1)))
        .containsExactlyInAnyOrder("を捨てる", "豊富な", "偏見");
  }

  @Test
  void distractorsAvoidMeaningsThatOverlapWithTheCorrectOne() {
    // 「妨げる」を含む類義語の訳は、正解と紛らわしいので誤答にしない(ほかに十分な候補があるとき)
    WordbookWord correct = withPos(1, "hamper", "v", "を妨げる");
    List<WordbookWord> pool = List.of(
        correct,
        withPos(2, "inhibit", "v", "を抑制する、妨げる"),
        withPos(3, "preclude", "v", "を妨げる、不可能にする"),
        withPos(4, "abandon", "v", "を捨てる"),
        withPos(5, "boost", "v", "を押し上げる"),
        withPos(6, "curb", "v", "を食い止める"),
        withPos(7, "abolish", "v", "を廃止する"));

    for (long seed = 0; seed < 30; seed++) {
      assertThat(WordbookPicker.distractors(correct, pool, 3, new Random(seed)))
          .doesNotContain("を抑制する、妨げる", "を妨げる、不可能にする");
    }
  }

  @Test
  void overlapIgnoresTheLeadingParticleAndParentheses() {
    assertThat(WordbookPicker.overlaps("を妨げる", "を抑制する、妨げる")).isTrue();
    assertThat(WordbookPicker.overlaps("を制定する", "(法律)を制定する")).isTrue();
    assertThat(WordbookPicker.overlaps("豊富な", "十分な、適切な")).isFalse();
  }
}
