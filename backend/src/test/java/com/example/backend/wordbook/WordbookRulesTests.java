package com.example.backend.wordbook;

import com.example.backend.wordbook.WordbookWord.TranslationStatus;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

class WordbookRulesTests {

  @Test
  void blankSentenceReplacesTheFirstOccurrenceIgnoringCase() {
    assertThat(WordbookSentences.blank("The Team had to abandon the plan, and then abandon it.", "abandon"))
        .isEqualTo("The Team had to _____ the plan, and then abandon it.");
  }

  @Test
  void answerMustBeAWholeWordInTheSentence() {
    assertThat(WordbookSentences.contains("They ran home.", "ran")).isTrue();
    assertThat(WordbookSentences.contains("They ran home.", "rant")).isFalse();
    assertThat(WordbookSentences.contains("Their rant was long.", "ran")).isFalse();
  }

  @Test
  void translationIsDoneOnlyWhenNeededPartsArePresent() {
    // 例文が無い語(手動登録)は語の訳だけで出題できる
    assertThat(WordbookTranslationRules.statusOf("捨てる", null, null)).isEqualTo(TranslationStatus.DONE);
    // 例文があるのに例文の訳が無い語は、穴埋めに使えないので未完了
    assertThat(WordbookTranslationRules.statusOf("捨てる", "We abandon it.", null))
        .isEqualTo(TranslationStatus.PENDING);
    assertThat(WordbookTranslationRules.statusOf("捨てる", "We abandon it.", "私たちはそれを捨てる。"))
        .isEqualTo(TranslationStatus.DONE);
    assertThat(WordbookTranslationRules.statusOf(null, null, null)).isEqualTo(TranslationStatus.PENDING);
    assertThat(WordbookTranslationRules.statusOf(" ", null, null)).isEqualTo(TranslationStatus.PENDING);
  }

  @Test
  void hintShowsTheFirstLetterAndTheLength() {
    assertThat(WordbookSentences.hint("abandoned")).isEqualTo("a________ (9文字)");
    assertThat(WordbookSentences.hint("go")).isEqualTo("g_ (2文字)");
    assertThat(WordbookSentences.hint("")).isEmpty();
    assertThat(WordbookSentences.hint(null)).isEmpty();
  }

  @Test
  void multiWordAnswersAreBlankedAndHintedWordByWord() {
    // 2語以上の語(due to など)は語句全体を1つの空欄にし、ヒントは語ごとの頭文字と語の数
    assertThat(WordbookSentences.blank("The flight was delayed due to heavy snow.", "due to"))
        .isEqualTo("The flight was delayed _____ heavy snow.");
    // 文中の語の間が改行・2つの空白でも見つける
    assertThat(WordbookSentences.contains("It was delayed due\nto snow.", "due to")).isTrue();
    assertThat(WordbookSentences.contains("It was delayed due  to snow.", "due to")).isTrue();
    // 語の一部だけの一致(undue to・due top)は答えにしない
    assertThat(WordbookSentences.contains("It was undue to say so.", "due to")).isFalse();
    assertThat(WordbookSentences.contains("It was due top priority.", "due to")).isFalse();
    assertThat(WordbookSentences.hint("due to")).isEqualTo("d__ t_ (2語)");
    assertThat(WordbookSentences.hint("in spite of")).isEqualTo("i_ s____ o_ (3語)");
  }

  @Test
  void headwordsMayHaveUpToFiveWords() {
    assertThat(WordbookService.normalizeWord("  Due   To ")).isEqualTo("due to");
    assertThat(WordbookService.normalizeWord("in the event that")).isEqualTo("in the event that");
    assertThat(WordbookService.normalizeWord("well-known")).isEqualTo("well-known");
    // 6語以上・数字・記号の入った語は登録しない(文や数字を登録しないため)
    org.assertj.core.api.Assertions.assertThatThrownBy(() -> WordbookService.normalizeWord("this is not a word list"))
        .isInstanceOf(IllegalArgumentException.class);
    org.assertj.core.api.Assertions.assertThatThrownBy(() -> WordbookService.normalizeWord("due to 3"))
        .isInstanceOf(IllegalArgumentException.class);
    org.assertj.core.api.Assertions.assertThatThrownBy(() -> WordbookService.normalizeWord("due, to"))
        .isInstanceOf(IllegalArgumentException.class);
  }
}
