package com.example.backend.dictation;

import org.junit.jupiter.api.Test;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

/** 文ごとの日本語訳。セット全体の訳を日本語の文に分け、英文の文に割り当てる */
class DictationTranslationsTests {

  @Test
  void splitsIntoSentencesAndDropsSpeakerLabels() {
    String translation = "女性:こんにちは、ダニエル。予約したいのですが、できますか?\n男性2:はい。大丈夫です!";
    assertThat(DictationTranslations.split(translation))
        .containsExactly("こんにちは、ダニエル。", "予約したいのですが、できますか?", "はい。", "大丈夫です!");
  }

  @Test
  void sameCountMapsOneToOne() {
    List<String> english = List.of("Hi, Daniel.", "I'd like to book a room.");
    assertThat(DictationTranslations.align(english, "女性:こんにちは、ダニエル。\n男性:部屋を予約したいのです。"))
        .containsExactly("こんにちは、ダニエル。", "部屋を予約したいのです。");
  }

  @Test
  void aJapaneseSentenceCoveringTwoEnglishSentencesIsShownForBoth() {
    // 英文3文を、日本語2文にまとめた訳(1文目が英文の1文目と2文目にまたがる)
    List<String> english = List.of("Hello everyone.", "Welcome to the tour.", "Please follow me to the main hall now.");
    List<String> ja = DictationTranslations.align(english, "皆さん、ツアーへようこそ。ではメインホールへお進みください。");
    assertThat(ja).hasSize(3);
    assertThat(ja.get(0)).isEqualTo("皆さん、ツアーへようこそ。");
    assertThat(ja.get(1)).isEqualTo("皆さん、ツアーへようこそ。");
    assertThat(ja.get(2)).isEqualTo("ではメインホールへお進みください。");
  }

  @Test
  void anEnglishSentenceMayGetSeveralJapaneseSentences() {
    List<String> english = List.of("This is a very long sentence that was translated into two sentences in Japanese.", "Thank you.");
    List<String> ja = DictationTranslations.align(english, "これはとても長い文です。日本語では2つの文に訳されました。ありがとう。");
    assertThat(ja.get(0)).isEqualTo("これはとても長い文です。日本語では2つの文に訳されました。");
    assertThat(ja.get(1)).isEqualTo("ありがとう。");
  }

  @Test
  void noTranslationGivesNothing() {
    assertThat(DictationTranslations.align(List.of("Hi.", "Bye."), null)).containsExactly(null, null);
    assertThat(DictationTranslations.align(List.of("Hi."), " ")).containsExactly((String) null);
  }
}
