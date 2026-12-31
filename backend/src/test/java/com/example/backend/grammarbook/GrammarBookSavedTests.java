package com.example.backend.grammarbook;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** 文法の教科書で保存した項目。何度送り直しても結果が変わらない */
@SpringBootTest
@AutoConfigureMockMvc
class GrammarBookSavedTests {

  @Autowired
  private MockMvc mvc;

  private ResultActions send(String heading, boolean saved) throws Exception {
    return mvc.perform(put("/api/grammar-book/saved").contentType(MediaType.APPLICATION_JSON)
        .content("{\"chapterId\":\"relative\",\"sectionId\":\"pronoun\",\"heading\":\"" + heading
            + "\",\"saved\":" + saved + "}"));
  }

  @Test
  void anItemIsSavedOnceAndCanBeRemoved() throws Exception {
    send("saved-test-who", true).andExpect(status().isNoContent());
    send("saved-test-who", true).andExpect(status().isNoContent());
    mvc.perform(get("/api/grammar-book/saved"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$[?(@.heading=='saved-test-who')].length()").value(org.hamcrest.Matchers.hasSize(1)));

    send("saved-test-who", false).andExpect(status().isNoContent());
    send("saved-test-who", false).andExpect(status().isNoContent());
    mvc.perform(get("/api/grammar-book/saved"))
        .andExpect(jsonPath("$[?(@.heading=='saved-test-who')]").isEmpty());
  }

  @Test
  void anEmptyHeadingIsRejected() throws Exception {
    send("", true).andExpect(status().isBadRequest());
  }
}
