package com.example.backend.dictation;

import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;

/** 文ごとの日本語訳。台本の行と訳の行を対応させ、行の中の文を割り当てる */
class DictationTranslationsTests {

  private static List<String> align(List<String> english, String script, String translation) {
    return DictationTranslations.align(english, script, translation, Map.of());
  }

  @Test
  void splitsIntoLinesAndSentencesAndDropsSpeakerLabels() {
    String translation = "女性:こんにちは、ダニエル。予約したいのですが、できますか?\n\n男性2:はい。大丈夫です!";
    assertThat(DictationTranslations.split(translation))
        .containsExactly(List.of("こんにちは、ダニエル。", "予約したいのですが、できますか?"), List.of("はい。", "大丈夫です!"));
  }

  @Test
  void splitsEnglishSentencesByScriptLine() {
    assertThat(DictationTranslations.byLine(List.of("Sure.", "Sure.", "Bye."), "Man: Sure.\nWoman: Sure. Bye."))
        .containsExactly(List.of("Sure."), List.of("Sure.", "Bye."));
    assertThat(DictationTranslations.byLine(List.of("Hello."), "Man: Sure.")).isEmpty();
  }

  @Test
  void aSentenceNeverTakesTheTranslationOfAnotherLine() {
    // 不具合の再現(l1738): 文字数の比で割り振ると、短い文に前の行の訳が付いた
    String script = "Narrator: The lounge is occupied until six, so your reception would begin half an hour later.\n"
        + "Narrator: The price stays as quoted. Could you let me know by Friday, before someone else asks?";
    String translation = "談話室は6時まで使われているので、会の開始は予定より30分遅くなります。\n"
        + "料金はお見積もりのままです。金曜までにお知らせいただけますか。";
    List<String> english = List.of("The lounge is occupied until six, so your reception would begin half an hour later.",
        "The price stays as quoted.", "Could you let me know by Friday, before someone else asks?");
    assertThat(align(english, script, translation)).containsExactly(
        "談話室は6時まで使われているので、会の開始は予定より30分遅くなります。",
        "料金はお見積もりのままです。", "金曜までにお知らせいただけますか。");
  }

  @Test
  void oneSentenceOnEitherSideTakesTheWholeLine() {
    assertThat(align(List.of("This was long.", "Hi.", "Bye."), "This was long.\nHi. Bye.", "長かった。本当に。\nやあ、またね。"))
        .containsExactly("長かった。本当に。", "やあ、またね。", "やあ、またね。");
  }

  @Test
  void theTableDecidesWhenTheCountsDiffer() {
    List<String> english = List.of("Hello everyone.", "Welcome to the tour.");
    String script = "Hello everyone. Welcome to the tour.";
    String translation = "皆さん。こんにちは。ツアーへようこそ。";
    assertThat(DictationTranslations.align(english, script, translation,
        Map.of(0, List.of(List.of(1, 2), List.of(3)))))
        .containsExactly("皆さん。こんにちは。", "ツアーへようこそ。");
    // 対応表に無ければ推測せず、行の訳全体を出す
    assertThat(align(english, script, translation)).containsExactly(translation, translation);
  }

  @Test
  void noTranslationGivesNothing() {
    assertThat(align(List.of("Hi.", "Bye."), "Hi. Bye.", null)).containsExactly(null, null);
    assertThat(align(List.of("Hi."), "Hi.", " ")).containsExactly((String) null);
  }
}
