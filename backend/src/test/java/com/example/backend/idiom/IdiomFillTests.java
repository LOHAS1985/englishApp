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

/** イディオム穴埋めの解答の記録。活用形で採点し、再送では二重に保存しない */
@SpringBootTest
@AutoConfigureMockMvc
class IdiomFillTests {

  @Autowired
  private MockMvc mvc;
  @Autowired
  private StudyLogRepository studyLogs;

  private String body(String id, String answer, String requestId) {
    return "{\"idiomId\":\"" + id + "\",\"answer\":\"" + answer + "\",\"durationSeconds\":5,\"clientRequestId\":\""
        + requestId + "\"}";
  }

  @Test
  void anInflectedAnswerIsCorrectAndLoggedOnce() throws Exception {
    long before = studyLogs.count();
    // i003 は come up with。例文に入っているのは came up with
    for (int i = 0; i < 2; i++) {
      mvc.perform(post("/api/idioms/fill/answer").contentType(MediaType.APPLICATION_JSON)
          .content(body("i003", "  Came  up with ", "idiom-fill-test-1")))
          .andExpect(status().isOk())
          .andExpect(jsonPath("$.correct").value(true))
          .andExpect(jsonPath("$.answer").value("came up with"));
    }
    assertThat(studyLogs.count()).isEqualTo(before + 1);
  }

  @Test
  void theBaseFormIsWrongWhenTheSentenceNeedsAnInflection() throws Exception {
    mvc.perform(post("/api/idioms/fill/answer").contentType(MediaType.APPLICATION_JSON)
        .content(body("i003", "come up with", "idiom-fill-test-2")))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.correct").value(false));
  }

  @Test
  void anUnknownIdiomIsNotFound() throws Exception {
    long before = studyLogs.count();
    mvc.perform(post("/api/idioms/fill/answer").contentType(MediaType.APPLICATION_JSON)
        .content(body("i999", "x", "idiom-fill-test-3")))
        .andExpect(status().isNotFound());
    assertThat(studyLogs.count()).isEqualTo(before);
  }
}
