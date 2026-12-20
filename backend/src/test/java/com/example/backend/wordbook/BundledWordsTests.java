package com.example.backend.wordbook;

import com.example.backend.wordbook.BundledWordBank.BundledWord;
import com.example.backend.wordbook.BundledWordBank.Example;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.json.JsonMapper;

import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.regex.Pattern;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * 同梱の単語帳(questions/wordbook)の形式チェック。語を追加・修正したら CI で検証される。
 * 穴埋めの答えが例文に1回だけ入ること、同じ語が重ならないことを確かめる。
 */
class BundledWordsTests {

  private static final JsonMapper MAPPER = JsonMapper.builder().build();

  private final BundledWordBank bank = new BundledWordBank(MAPPER);
  private final List<BundledWord> all = bank.all();
  @Test
  void bundledListHasAtLeastSevenHundredWordsWithAscendingIds() {
    // 毎日100語ずつ足すので、語数は固定しない。id は w0001 からの番号で、ファイルの順に増えていく(足すときの番号の付け間違いに気づくため)。
    // 消した語の番号は抜けたままにする(利用者の単語帳の語は番号で結び付いているので、詰めると別の語に変わる)。
    // 新しい語は最大の番号の次から付ける
    assertThat(all).hasSizeGreaterThanOrEqualTo(700);
    int previous = 0;
    for (BundledWord item : all) {
      assertThat(item.id()).as(item.word() + " の id").matches("w\\d{4,}");
      int number = Integer.parseInt(item.id().substring(1));
      assertThat(number).as(item.id() + " は前の語(w%04d)より大きい", previous).isGreaterThan(previous);
      previous = number;
    }
  }

  @Test
  void noTwoBundledWordsAreTheSameWordIncludingInflections() {
    // 同じ語(変化形を含む)が2つあると、同梱の登録の時に片方が黙って飛ばされてしまう
    for (int i = 0; i < all.size(); i++) {
      for (int j = i + 1; j < all.size(); j++) {
        assertThat(WordForms.sameWord(all.get(i).word(), all.get(j).word()))
            .as(all.get(i).word() + " と " + all.get(j).word() + " は同じ語").isFalse();
      }
    }
  }

  @Test
  void wordsAreUniqueEnglishHeadwords() {
    // 英小文字の1語か、climate change・credit card のように句全体で一つの名詞になる複合名詞(品詞 n)だけ。
    // given that・due to・take over のような、文の中でつなぐ語句・句動詞・慣用表現はイディオム(questions/idioms)で扱う
    // (2026-12-20 に利用者が決めた区別。迷ったら、a・the を付けて名詞として使えるなら単語帳)
    Set<String> idioms = new HashSet<>();
    for (var idiom : new com.example.backend.idiom.IdiomBank(MAPPER).all()) {
      idioms.add(idiom.phrase().toLowerCase());
    }
    Set<String> seen = new HashSet<>();
    for (BundledWord item : all) {
      assertThat(WordForms.isHeadword(item.word())).as(item.id() + " " + item.word() + " の形").isTrue();
      if (item.word().contains(" ")) {
        assertThat(item.pos()).as(item.id() + " " + item.word() + " は2語以上なので複合名詞(n)だけ。ほかの語句はイディオムへ")
            .isEqualTo("n");
      }
      assertThat(idioms).as(item.id() + " " + item.word() + " はイディオムにもある").doesNotContain(item.word().toLowerCase());
      assertThat(seen.add(item.word().toLowerCase())).as("重複: " + item.word()).isTrue();
    }
  }

  @Test
  void meaningAndExampleAreFilled() {
    for (BundledWord item : all) {
      assertThat(item.meaningJa()).as(item.id()).isNotBlank();
      assertThat(item.example()).as(item.id()).isNotNull();
      assertThat(item.example().en()).as(item.id()).isNotBlank();
      assertThat(item.example().ja()).as(item.id()).isNotBlank();
      assertThat(item.example().answer()).as(item.id()).isNotBlank();
    }
  }

  @Test
  void answerAppearsExactlyOnceInTheSentenceAndIsAFormOfTheWord() {
    for (BundledWord item : all) {
      Example ex = item.example();
      Pattern answer = Pattern.compile("(?i)(?<![A-Za-z])" + Pattern.quote(ex.answer()) + "(?![A-Za-z])");
      var matcher = answer.matcher(ex.en());
      int count = 0;
      while (matcher.find()) {
        count++;
      }
      assertThat(count).as(item.id() + " 答えが例文に1回だけ入ること").isEqualTo(1);
      assertThat(WordForms.sameWord(item.word(), ex.answer()))
          .as(item.id() + " 答えは見出し語の変化形であること").isTrue();
    }
  }

  @Test
  void acceptedAnswersAreOtherWordsWithTheSameHint() {
    // 別解はヒント(頭文字と文字数)が同じで区別できない類義語に限る。見出し語の変化形は元から正解になるので不要
    for (BundledWord item : all) {
      String answer = item.example().answer();
      for (String alt : item.example().accept()) {
        assertThat(WordForms.isHeadword(alt)).as(item.id() + " の別解 " + alt + " の形").isTrue();
        assertThat(WordForms.sameWord(item.word(), alt)).as(item.id() + " の別解 " + alt + " は見出し語の変化形").isFalse();
        // 2語以上の答えは語ごとの頭文字と語の数がヒントなので、別解もヒントが同じであること
        assertThat(WordbookSentences.hint(alt)).as(item.id() + " の別解 " + alt + " のヒント")
            .isEqualTo(WordbookSentences.hint(answer.toLowerCase()));
      }
    }
  }

  @Test
  void sentencesAreNotTooShortOrTooLong() {
    for (BundledWord item : all) {
      int words = item.example().en().trim().split("\s+").length;
      assertThat(words).as(item.id()).isBetween(9, 25);
    }
  }

  @Test
  void everyWordHasAPartOfSpeechAndALevel() {
    java.util.Map<Integer, Integer> perLevel = new java.util.TreeMap<>();
    for (BundledWord item : all) {
      assertThat(item.pos()).as(item.id() + " 品詞").isIn("v", "adj", "n", "adv", "prep", "conj");
      // 1=600点・2=730点・3=860点・4=930点/英検準1級
      assertThat(item.level()).as(item.id() + " 水準").isNotNull().isBetween(1, 4);
      perLevel.merge(item.level(), 1, Integer::sum);
      // 動詞の訳は「を〜」「〜する」、形容詞の訳は「〜な」などの形(品詞の付け間違いに気づくため)
      String first = item.meaningJa().split("、")[0];
      if (item.pos().equals("v")) {
        assertThat(first).as(item.id() + " 動詞の訳").matches("^(を|に|と|から|[(（]).*|.*(する|る|う|く|む|ぶ|す|つ|ぬ|ぐ)$");
      }
    }
    // どの水準も一定の数がある(付け忘れで偏っていないか)
    assertThat(perLevel.keySet()).as("水準の種類").containsExactly(1, 2, 3, 4);
    assertThat(perLevel.values()).as("水準ごとの語数 " + perLevel).allMatch(n -> n >= 50);
  }

  @Test
  void noTwoWordsShareTheSameBlankedSentence() {
    // 同じ空欄の文が2つあると、どちらの語を入れても正解になってしまい、穴埋めで答えが決まらない
    Set<String> seen = new HashSet<>();
    for (BundledWord item : all) {
      Example ex = item.example();
      String blanked = ex.en().replaceFirst("(?i)(?<![A-Za-z])" + Pattern.quote(ex.answer()) + "(?![A-Za-z])", "_____");
      assertThat(seen.add(blanked.toLowerCase())).as(item.id() + " 空欄にした文が別の語と同じ: " + blanked).isTrue();
    }
  }

  /** 品詞ごとの主な意味。出題の意味だけを見て、ほかの品詞・意味が無いと思い込まないように見せる */
  @Test
  void everyWordHasSensesByPartOfSpeech() {
    Set<String> allowed = Set.of("動詞", "名詞", "形容詞", "副詞", "前置詞", "接続詞");
    java.util.Map<String, String> posNames = java.util.Map.of("v", "動詞", "n", "名詞", "adj", "形容詞", "adv", "副詞", "prep", "前置詞", "conj", "接続詞");
    for (BundledWord w : all) {
      assertThat(w.senses()).as(w.word()).isNotEmpty();
      Set<String> seen = new HashSet<>();
      for (BundledWordBank.Sense sense : w.senses()) {
        assertThat(sense.pos()).as(w.word()).isIn(allowed);
        // 同じ品詞は1つにまとめる(画面で同じ見出しが2回出ないように)
        assertThat(seen.add(sense.pos())).as(w.word() + " の " + sense.pos()).isTrue();
        assertThat(sense.meaningJa()).as(w.word()).isNotBlank();
      }
      // 出題の品詞(pos)の意味は必ず含める
      assertThat(seen).as(w.word()).contains(posNames.get(w.pos()));
    }
  }

  @Test
  void sensesAreFoundByIdHeadwordAndInflectedForm() {
    BundledWordBank bank = new BundledWordBank(MAPPER);
    // remedy は名詞と動詞の両方で使う(出題の意味は名詞)
    assertThat(bank.sensesOf(null, "remedy")).extracting(BundledWordBank.Sense::pos)
        .containsExactly("名詞", "動詞");
    assertThat(bank.sensesOf("w0392", "anything")).isEqualTo(bank.sensesOf(null, "remedy"));
    assertThat(bank.sensesOf(null, "Remedy")).hasSize(2);
    // 変化形で登録した語も同じ語として引く
    assertThat(bank.sensesOf(null, "abandoned")).isEqualTo(bank.sensesOf(null, "abandon"));
    // 同梱語に無い語は空
    assertThat(bank.sensesOf(null, "zzzz")).isEmpty();
    assertThat(bank.sensesOf(null, null)).isEmpty();
  }

  /** 穴埋めの問題文になるので、例文は英語の1文(語の並び・見出しではない) */
  @Test
  void everyExampleIsASentence() {
    for (BundledWord w : all) {
      assertThat(WordbookSentences.isSentence(w.example().en())).as(w.id() + " " + w.example().en()).isTrue();
    }
  }
}
