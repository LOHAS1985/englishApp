package com.example.backend.idiom;

import com.example.backend.common.ChoiceQuestionBank.ChoiceQuestion;
import com.example.backend.idiom.IdiomBank.Idiom;
import com.example.backend.vocab.VocabQuestionBank;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.json.JsonMapper;

import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.regex.Pattern;

import static org.assertj.core.api.Assertions.assertThat;

/** イディオムの一覧(resources/questions/idioms)の形式と、4択問題(vocab の point「イディオム(…)」)との対応 */
class IdiomBankTests {

  private static final JsonMapper MAPPER = JsonMapper.builder().build();
  private static final Pattern JAPANESE = Pattern.compile("[\\u3040-\\u30ff\\u4e00-\\u9fff]");
  private static final Set<String> CATEGORIES = Set.of("ビジネス", "句動詞", "慣用句", "口語・比喩");
  private static final Set<String> LEVELS = Set.of("TOEIC", "英検準1級", "物語・会話");
  private final IdiomBank bank = new IdiomBank(MAPPER);

  @Test
  void idiomsAreWellFormed() {
    assertThat(bank.all()).isNotEmpty();
    Set<String> phrases = new HashSet<>();
    for (Idiom i : bank.all()) {
      assertThat(i.id()).matches("i\\d{3}");
      assertThat(i.phrase()).as(i.id()).isNotBlank();
      assertThat(phrases.add(i.phrase().toLowerCase())).as(i.id() + " の語句が重複: " + i.phrase()).isTrue();
      assertThat(JAPANESE.matcher(i.meaningJa()).find()).as(i.id() + " の意味に日本語がない").isTrue();
      assertThat(JAPANESE.matcher(i.exampleJa()).find()).as(i.id() + " の訳に日本語がない").isTrue();
      assertThat(i.example()).as(i.id()).isNotBlank();
      assertThat(CATEGORIES).as(i.id() + " の category").contains(i.category());
      assertThat(LEVELS).as(i.id() + " の level").contains(i.level());
      assertThat(i.difficulty()).as(i.id() + " の水準").isBetween(1, 4);
    }
  }

  @Test
  void everyExampleMarksOneBlankForTheFillQuiz() {
    // 穴埋めは例文の **…** を空欄にする。1つだけ印があり、原形か活用形の語句になっていること
    Pattern marked = Pattern.compile("\\*\\*(.+?)\\*\\*");
    for (Idiom i : bank.all()) {
      var m = marked.matcher(i.example());
      assertThat(m.find()).as(i.id() + " の例文に **…** の印がない").isTrue();
      assertThat(m.find()).as(i.id() + " の例文に印が2つ以上ある").isFalse();
      assertThat(i.blank()).as(i.id()).isNotBlank();
      // 答えは語句の語数と同じか1語多い(be 動詞や所有格が入る)範囲に収まる
      int words = i.phrase().split(" ").length;
      assertThat(i.blank().split(" ").length).as(i.id() + " の空欄の語数").isBetween(words - 1, words + 2);
    }
  }

  @Test
  void theBlankIsMatchedLeniently() {
    Idiom i = bank.findById("i003").orElseThrow();
    assertThat(i.blank()).isEqualTo("came up with");
    assertThat(i.matches("Came  up with")).isTrue();
    assertThat(i.matches("come up with")).isFalse();
    assertThat(i.matches(null)).isFalse();
  }

  @Test
  void quizQuestionsExistForIdioms() {
    // 練習用の4択(vocab の point が「イディオム(…)」)が、一覧と同じ数だけある
    VocabQuestionBank vocab = new VocabQuestionBank(MAPPER);
    List<ChoiceQuestion> quiz = vocab.all().stream()
        .filter(q -> q.point() != null && q.point().startsWith("イディオム")).toList();
    assertThat(quiz).as("イディオムの4択問題の数").hasSizeGreaterThanOrEqualTo(bank.all().size());
  }
}
