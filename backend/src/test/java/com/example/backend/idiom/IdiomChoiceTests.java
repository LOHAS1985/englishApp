package com.example.backend.idiom;

import com.example.backend.stats.StudyLogRepository;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** イディオム4択(日本語訳を選ぶ)の解答の記録。選んだ訳のイディオム ID が出題と同じなら正解 */
@SpringBootTest
@AutoConfigureMockMvc
class IdiomChoiceTests {

  @Autowired
  private MockMvc mvc;
  @Autowired
  private StudyLogRepository studyLogs;

  private String body(String id, String answer, String requestId) {
    return "{\"idiomId\":\"" + id + "\",\"answer\":\"" + answer + "\",\"durationSeconds\":5,\"clientRequestId\":\""
        + requestId + "\"}";
  }

  @Test
  void theMatchingMeaningIsCorrectAndLoggedOnce() throws Exception {
    long before = studyLogs.count();
    for (int i = 0; i < 2; i++) {
      mvc.perform(post("/api/idioms/choice/answer").contentType(MediaType.APPLICATION_JSON)
          .content(body("i003", "i003", "idiom-choice-test-1")))
          .andExpect(status().isOk())
          .andExpect(jsonPath("$.correct").value(true));
    }
    assertThat(studyLogs.count()).isEqualTo(before + 1);
  }

  @Test
  void anotherMeaningIsWrong() throws Exception {
    mvc.perform(post("/api/idioms/choice/answer").contentType(MediaType.APPLICATION_JSON)
        .content(body("i003", "i004", "idiom-choice-test-2")))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.correct").value(false));
  }

  @Test
  void anUnknownIdiomIsNotFound() throws Exception {
    mvc.perform(post("/api/idioms/choice/answer").contentType(MediaType.APPLICATION_JSON)
        .content(body("i999", "i003", "idiom-choice-test-3")))
        .andExpect(status().isNotFound());
  }
}
