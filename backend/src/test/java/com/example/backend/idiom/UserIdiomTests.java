package com.example.backend.idiom;

import com.jayway.jsonpath.JsonPath;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** 利用者が追加したイディオム。同梱の語句と同じように解答・色付けができ、消せる */
@SpringBootTest
@AutoConfigureMockMvc
class UserIdiomTests {

  @Autowired
  private MockMvc mvc;

  private ResultActions add(String phrase, String meaningJa, String example) throws Exception {
    return mvc.perform(post("/api/idioms/mine").contentType(MediaType.APPLICATION_JSON)
        .content("{\"phrase\":\"" + phrase + "\",\"meaningJa\":\"" + meaningJa + "\",\"example\":\"" + example + "\"}"));
  }

  @Test
  void anAddedIdiomCanBeAnsweredColoredAndDeleted() throws Exception {
    String body = add("test out the waters", "様子を見る", "We will **test out the waters** first.")
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.category").value("自分で追加"))
        .andReturn().getResponse().getContentAsString();
    String id = JsonPath.read(body, "$.id");

    mvc.perform(get("/api/idioms/mine"))
        .andExpect(jsonPath("$[?(@.id=='" + id + "')].phrase").value("test out the waters"));
    mvc.perform(post("/api/idioms/fill/answer").contentType(MediaType.APPLICATION_JSON)
        .content("{\"idiomId\":\"" + id + "\",\"answer\":\"Test out the waters\",\"clientRequestId\":\"user-idiom-1\"}"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.correct").value(true));
    mvc.perform(put("/api/idioms/" + id + "/color").contentType(MediaType.APPLICATION_JSON).content("{\"color\":\"RED\"}"))
        .andExpect(status().isOk());

    mvc.perform(delete("/api/idioms/mine/" + id)).andExpect(status().isNoContent());
    mvc.perform(get("/api/idioms/progress"))
        .andExpect(jsonPath("$[?(@.idiomId=='" + id + "')]").isEmpty());
    mvc.perform(delete("/api/idioms/mine/" + id)).andExpect(status().isNotFound());
  }

  @Test
  void duplicatesAndBadInputAreRejected() throws Exception {
    add("Follow up on", "重複", "").andExpect(status().isBadRequest());
    add("word", "1語", "").andExpect(status().isBadRequest());
    add("no meaning here", "", "").andExpect(status().isBadRequest());
    add("no mark here", "印なし", "There is no mark here.").andExpect(status().isBadRequest());
    add("twice added phrase", "一度目", "").andExpect(status().isOk());
    add("Twice Added Phrase", "二度目", "").andExpect(status().isBadRequest());
    mvc.perform(delete("/api/idioms/mine/i001")).andExpect(status().isNotFound());
  }
}
