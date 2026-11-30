package com.example.backend.accesslog;

import com.example.backend.common.GeminiApiClient;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;

import static org.assertj.core.api.Assertions.assertThat;

/** サーバー側のエラーを記録し、週次のアクセスレポートに件数を出す */
@SpringBootTest
class ErrorEventTests {

  @Autowired
  private ErrorEventService errorEvents;
  @Autowired
  private ErrorEventRepository repository;

  @Test
  void errorsAreCountedInTheWeeklyReport() {
    repository.deleteAll();
    assertThat(errorEvents.report(7)).contains("0 件").contains("ありませんでした");

    errorEvents.record("HTTP", "POST /api/writing/score 502", null);
    errorEvents.record("HTTP", "POST /api/writing/score 502", null);
    errorEvents.record("Gemini", "呼び出しの失敗", "429 Too Many Requests");

    String report = errorEvents.report(7);
    assertThat(report).contains("3 件").contains("2 件  HTTP POST /api/writing/score 502")
        .contains("1 件  Gemini 呼び出しの失敗").contains("429 Too Many Requests");
  }

  @Test
  void messagesAreShortenedAndSecretLikeStringsAreHidden() {
    assertThat(ErrorEventService.sanitize("key=AIzaSyA1234567890abcdefghijklmnopqrstuv failed"))
        .isEqualTo("key=*** failed");
    assertThat(ErrorEventService.sanitize("error ".repeat(100))).hasSize(ErrorEventService.MESSAGE_LIMIT);
    assertThat(ErrorEventService.sanitize("  ")).isNull();
  }

  @Test
  void pathsAreGroupedById() {
    assertThat(AccessLogFilter.normalize("/api/wordbook/words/123/color")).isEqualTo("/api/wordbook/words/{id}/color");
    assertThat(AccessLogFilter.normalize("/api/listening/practice/l0123/reveal"))
        .isEqualTo("/api/listening/practice/l0123/reveal");
  }

  @Test
  void geminiClientIsWiredToRecordFailures(@Autowired GeminiApiClient gemini) {
    assertThat(gemini).extracting("errorEvents").isSameAs(errorEvents);
  }
}
