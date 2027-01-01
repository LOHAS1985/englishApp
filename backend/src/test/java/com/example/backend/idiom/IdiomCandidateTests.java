package com.example.backend.idiom;

import com.jayway.jsonpath.JsonPath;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import tools.jackson.databind.json.JsonMapper;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** イディオムの追加候補。英語だけを入れ、夜間の作業には鍵を持つ呼び出しだけに渡す */
@SpringBootTest(properties = "access-log.key=test-log-key")
@AutoConfigureMockMvc
class IdiomCandidateTests {

  @Autowired
  private MockMvc mvc;

  private ResultActions add(String phrase) throws Exception {
    return mvc.perform(post("/api/idiom-candidates").contentType(MediaType.APPLICATION_JSON)
        .content("{\"phrase\":\"" + phrase + "\"}"));
  }

  @Test
  void aCandidateWaitsForTheNightlyCheckAndCanBeRemoved() throws Exception {
    String body = add("test out the waters").andExpect(status().isOk())
        .andExpect(jsonPath("$.status").value("PENDING"))
        .andReturn().getResponse().getContentAsString();
    Number id = JsonPath.read(body, "$.id");

    mvc.perform(get("/api/idiom-candidates/export")).andExpect(status().isForbidden());
    mvc.perform(get("/api/idiom-candidates/export").header("X-Access-Log-Key", "test-log-key"))
        .andExpect(jsonPath("$[?(@=='test out the waters')]").isNotEmpty());

    mvc.perform(delete("/api/idiom-candidates/" + id)).andExpect(status().isNoContent());
    mvc.perform(delete("/api/idiom-candidates/" + id)).andExpect(status().isNotFound());
  }

  @Test
  void duplicatesAndBadInputAreRejected() throws Exception {
    add("Follow up on").andExpect(status().isBadRequest());
    add("word").andExpect(status().isBadRequest());
    add("日本語 の 語句").andExpect(status().isBadRequest());
    add("twice added candidate").andExpect(status().isOk());
    add("Twice Added Candidate").andExpect(status().isBadRequest());
  }

  @Test
  void theResultFileIsWellFormed() {
    IdiomCandidateResults results = new IdiomCandidateResults(JsonMapper.builder().build());
    assertThat(results.find("no such candidate")).isEmpty();
  }
}
