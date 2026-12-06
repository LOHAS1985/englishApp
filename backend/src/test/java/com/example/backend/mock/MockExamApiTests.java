package com.example.backend.mock;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import static org.hamcrest.Matchers.greaterThan;
import static org.hamcrest.Matchers.hasSize;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** 模試の API。本番と同じ区切りの順番・制限時間で出題し、正解を画面に渡さず、提出すると結果を保存する */
@SpringBootTest
@AutoConfigureMockMvc
class MockExamApiTests {

  private static final JsonMapper MAPPER = JsonMapper.builder().build();

  @Autowired
  private MockMvc mvc;

  @Test
  void toeicStartsWithListeningThenReadingAndNeverSendsTheAnswers() throws Exception {
    mvc.perform(post("/api/mock/start"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.sections[0].skill").value("listening"))
        .andExpect(jsonPath("$.sections[0].minutes").value(45))
        .andExpect(jsonPath("$.sections[1].skill").value("reading"))
        .andExpect(jsonPath("$.sections[1].minutes").value(75))
        // Part 5 は本番どおり 30 問
        .andExpect(jsonPath("$.sections[1].items[?(@.feature=='grammar')]", hasSize(30)))
        // 正解と解説は、提出するまで画面に渡さない
        .andExpect(jsonPath("$..answer").doesNotExist())
        .andExpect(jsonPath("$..explanation").doesNotExist());
  }

  @Test
  void eikenStartsWithTheWrittenPartThenListeningWithWritingTasks() throws Exception {
    mvc.perform(post("/api/mock/start").param("exam", "eiken"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.exam").value("eiken"))
        .andExpect(jsonPath("$.sections[0].skill").value("reading"))
        .andExpect(jsonPath("$.sections[0].minutes").value(90))
        .andExpect(jsonPath("$.sections[1].skill").value("listening"))
        .andExpect(jsonPath("$.sections[1].minutes").value(30))
        .andExpect(jsonPath("$.sections[0].items[?(@.feature=='vocab')]", hasSize(18)))
        .andExpect(jsonPath("$.sections[0].items[?(@.feature=='writing')]", hasSize(2)))
        .andExpect(jsonPath("$..answer").doesNotExist());
  }

  @Test
  void aSubmissionWithNoAnswersScoresZeroAndIsSavedInTheHistory() throws Exception {
    JsonNode exam = MAPPER.readTree(mvc.perform(post("/api/mock/start")).andReturn().getResponse().getContentAsString());
    StringBuilder sections = new StringBuilder();
    for (JsonNode section : exam.get("sections")) {
      StringBuilder items = new StringBuilder();
      for (JsonNode item : section.get("items")) {
        if (items.length() > 0) {
          items.append(',');
        }
        items.append("{\"feature\":\"").append(item.get("feature").asString()).append("\",\"id\":\"")
            .append(item.get("id").asString()).append("\",\"answers\":[]}");
      }
      if (sections.length() > 0) {
        sections.append(',');
      }
      sections.append("{\"skill\":\"").append(section.get("skill").asString())
          .append("\",\"durationSeconds\":60,\"items\":[").append(items).append("]}");
    }

    mvc.perform(post("/api/mock/submit").contentType(MediaType.APPLICATION_JSON)
        .content("{\"exam\":\"toeic\",\"sections\":[" + sections + "]}"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.listening.correct").value(0))
        .andExpect(jsonPath("$.listening.total").value(greaterThan(0)))
        .andExpect(jsonPath("$.reading.correct").value(0))
        .andExpect(jsonPath("$.parts", hasSize(greaterThan(0))));

    mvc.perform(get("/api/mock/history").param("exam", "toeic"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$", hasSize(greaterThan(0))));
  }
}
