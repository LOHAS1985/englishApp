package com.example.backend.common;

import com.example.backend.grammar.GrammarQuestionBank;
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

/** 画面が出題の選び方に使う解答履歴。解いた問題が新しい順に入り、対象外の機能は分かる文言で断る */
@SpringBootTest
@AutoConfigureMockMvc
class PracticeHistoryApiTests {

  @Autowired
  private MockMvc mvc;
  @Autowired
  private GrammarQuestionBank grammar;

  @Test
  void aSolvedGrammarQuestionAppearsFirstWithItsResult() throws Exception {
    String id = grammar.ids().get(0);
    String answer = grammar.findById(id).orElseThrow().answer();
    mvc.perform(post("/api/grammar/answer").contentType(MediaType.APPLICATION_JSON)
        .content("{\"questionId\":\"" + id + "\",\"selectedChoice\":\"" + answer + "\"}"))
        .andExpect(status().isOk());

    mvc.perform(get("/api/practice/history").param("feature", "grammar"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$[0].itemId").value(id))
        .andExpect(jsonPath("$[0].questionNo").value(1))
        .andExpect(jsonPath("$[0].correct").value(true));
  }

  @Test
  void everyFeatureTheScreenPicksFromReturnsAList() throws Exception {
    for (String feature : new String[] { "grammar", "vocab", "reading", "listening" }) {
      mvc.perform(get("/api/practice/history").param("feature", feature))
          .andExpect(status().isOk())
          .andExpect(jsonPath("$").isArray());
    }
  }

  @Test
  void aFeatureWithoutClientSidePickingIsRejectedWithAClearMessage() throws Exception {
    mvc.perform(get("/api/practice/history").param("feature", "writing"))
        .andExpect(status().isBadRequest())
        .andExpect(jsonPath("$.error").value("この機能の履歴は取得できません: writing"));
  }

  @Test
  void theFeatureIsRequired() throws Exception {
    mvc.perform(get("/api/practice/history")).andExpect(status().is4xxClientError());
  }
}
