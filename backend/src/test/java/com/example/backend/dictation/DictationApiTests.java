package com.example.backend.dictation;

import com.example.backend.stats.StudyLogRepository;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** ディクテーションの解答の記録と履歴 */
@SpringBootTest
@AutoConfigureMockMvc
class DictationApiTests {

  @Autowired
  private MockMvc mvc;
  @Autowired
  private DictationBank bank;
  @Autowired
  private DictationRecordRepository records;
  @Autowired
  private StudyLogRepository studyLogs;

  private String body(String setId, int index, String typed, String requestId) {
    return "{\"setId\":\"" + setId + "\",\"sentenceIndex\":" + index + ",\"typed\":\"" + typed
        + "\",\"plays\":2,\"durationSeconds\":30,\"clientRequestId\":\"" + requestId + "\"}";
  }

  @Test
  void gradesRecordsOnceAndListsHistory() throws Exception {
    var set = bank.all().get(0);
    String expected = set.sentences().get(0).text();
    long before = records.count();
    long logsBefore = studyLogs.count();
    String typed = expected.replace("\"", "");
    for (int i = 0; i < 2; i++) {
      mvc.perform(post("/api/dictation/answer").contentType(MediaType.APPLICATION_JSON)
          .content(body(set.setId(), 0, typed, "dict-req-1")))
          .andExpect(status().isOk())
          .andExpect(jsonPath("$.totalWords").value(DictationGrader.grade(expected, typed, set.names()).totalWords()));
    }
    // 再送では記録を増やさない
    assertThat(records.count()).isEqualTo(before + 1);
    assertThat(studyLogs.count()).isEqualTo(logsBefore + 1);
    mvc.perform(get("/api/dictation/history"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$[0].setId").value(set.setId()))
        .andExpect(jsonPath("$[0].plays").value(2));
  }

  @Test
  void rejectsUnknownSetOrSentence() throws Exception {
    mvc.perform(post("/api/dictation/answer").contentType(MediaType.APPLICATION_JSON)
        .content(body("l9999", 0, "x", "dict-req-2")))
        .andExpect(status().isNotFound());
    var set = bank.all().get(0);
    mvc.perform(post("/api/dictation/answer").contentType(MediaType.APPLICATION_JSON)
        .content(body(set.setId(), set.sentences().size(), "x", "dict-req-3")))
        .andExpect(status().isNotFound());
  }
}
