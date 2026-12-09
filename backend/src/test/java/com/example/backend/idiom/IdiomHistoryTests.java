package com.example.backend.idiom;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** イディオムの最近の解答。4択・穴埋めの解答を、新しい順に○×つきで返す(学習ログから引く) */
@SpringBootTest
@AutoConfigureMockMvc
class IdiomHistoryTests {

  @Autowired
  private MockMvc mvc;

  @Test
  void theNewestAnswersComeFirstWithTheirResult() throws Exception {
    // 4択で正解(i030 の訳を選ぶ)→ 穴埋めで不正解(答えを見る = 空の答え)
    mvc.perform(post("/api/idioms/choice/answer").contentType(MediaType.APPLICATION_JSON)
        .content("{\"idiomId\":\"i030\",\"answer\":\"i030\",\"durationSeconds\":3,\"clientRequestId\":\"idiom-history-1\"}"))
        .andExpect(status().isOk());
    mvc.perform(post("/api/idioms/fill/answer").contentType(MediaType.APPLICATION_JSON)
        .content("{\"idiomId\":\"i031\",\"answer\":\"\",\"durationSeconds\":3,\"clientRequestId\":\"idiom-history-2\"}"))
        .andExpect(status().isOk());

    mvc.perform(get("/api/idioms/history"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$[0].idiomId").value("i031"))
        .andExpect(jsonPath("$[0].correct").value(false))
        .andExpect(jsonPath("$[0].phrase").isNotEmpty())
        .andExpect(jsonPath("$[1].idiomId").value("i030"))
        .andExpect(jsonPath("$[1].correct").value(true));
  }
}
