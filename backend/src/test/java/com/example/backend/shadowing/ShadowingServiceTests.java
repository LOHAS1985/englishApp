package com.example.backend.shadowing;

import com.example.backend.dictation.DictationGrader.Score;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

class ShadowingServiceTests {

  @Test
  void passesWhenAtLeastEightyPercentOfWordsMatch() {
    assertThat(ShadowingService.passed(new Score(8, 10))).isTrue();
    assertThat(ShadowingService.passed(new Score(7, 10))).isFalse();
    assertThat(ShadowingService.passed(new Score(10, 10))).isTrue();
  }

  @Test
  void emptySentenceNeverPasses() {
    assertThat(ShadowingService.passed(new Score(0, 0))).isFalse();
  }

  @Test
  void promptHasTheSentenceAndFixedOutputFields() {
    String prompt = ShadowingService.prompt("The meeting has been moved to Friday.");
    assertThat(prompt).contains("The meeting has been moved to Friday.")
        .contains("\"score\"").contains("\"unclearWords\"").contains("\"feedback\"").contains("\"tip\"");
  }
}
