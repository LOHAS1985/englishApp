package com.example.backend.dictation;

import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

/** 採点の規則。画面の dictationGrade.test.ts と同じ例を使う */
class DictationGraderTests {

  @Test
  void ignoresCasePunctuationAndNumberStyle() {
    // 数は採点しないので、書き方(twelve と 12)は問わず、英文の語の数にも入らない
    assertThat(DictationGrader.grade("About twelve.", "about 12")).isEqualTo(new DictationGrader.Score(1, 1));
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

  @Test
  void comparesBlanksByPosition() {
    assertThat(DictationGrader.grade("I have a job.", "I|have|a|job")).isEqualTo(new DictationGrader.Score(4, 4));
    assertThat(DictationGrader.grade("I have a job.", "I|a||job")).isEqualTo(new DictationGrader.Score(2, 4));
    assertThat(DictationGrader.grade("the cat the dog", "cat|the|dog|").correctWords()).isZero();
    assertThat(DictationGrader.grade("Hi, Daniel.", "hi|Daniel", java.util.Set.of("daniel")))
        .isEqualTo(new DictationGrader.Score(1, 1));
  }
}
