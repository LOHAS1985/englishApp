package com.example.backend.dictation;

import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

/** 採点の規則。画面の dictationGrade.test.ts と同じ例を使う */
class DictationGraderTests {

  @Test
  void ignoresCasePunctuationAndNumberStyle() {
    assertThat(DictationGrader.grade("About twelve.", "about 12").correctWords()).isEqualTo(2);
    assertThat(DictationGrader.grade("Hi, Daniel.", "hi daniel").allCorrect()).isTrue();
    assertThat(DictationGrader.grade("I’m trying.", "I'm trying").allCorrect()).isTrue();
    assertThat(DictationGrader.grade("It costs $1,000.", "it costs 1000").allCorrect()).isTrue();
  }

  @Test
  void countsWordsInOrder() {
    DictationGrader.Score s = DictationGrader.grade("They have their quarterly review then.",
        "they have the quarter review then");
    assertThat(s.correctWords()).isEqualTo(4);
    assertThat(s.totalWords()).isEqualTo(6);
    assertThat(DictationGrader.grade("a b c", "c b a").correctWords()).isEqualTo(1);
    assertThat(DictationGrader.grade("Not great.", "").correctWords()).isZero();
  }
}
