package com.example.backend.idiom;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** イディオムの色と復習の状態。間違えたら赤、色は手動で付けられる */
@SpringBootTest
@AutoConfigureMockMvc
class IdiomProgressTests {

  @Autowired
  private MockMvc mvc;

  @Test
  void aWrongAnswerTurnsTheIdiomRedAndSchedulesTomorrow() throws Exception {
    mvc.perform(post("/api/idioms/choice/answer").contentType(MediaType.APPLICATION_JSON)
        .content("{\"idiomId\":\"i010\",\"answer\":\"i011\",\"durationSeconds\":3,\"clientRequestId\":\"idiom-progress-1\"}"))
        .andExpect(status().isOk());
    mvc.perform(get("/api/idioms/progress"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$[?(@.idiomId=='i010')].color").value("RED"))
        .andExpect(jsonPath("$[?(@.idiomId=='i010')].reviewStage").value(0));
  }

  @Test
  void theColorCanBeSetAndAnUnknownColorIsRejected() throws Exception {
    mvc.perform(put("/api/idioms/i020/color").contentType(MediaType.APPLICATION_JSON).content("{\"color\":\"BLUE\"}"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.color").value("BLUE"));
    mvc.perform(put("/api/idioms/i020/color").contentType(MediaType.APPLICATION_JSON).content("{\"color\":\"PINK\"}"))
        .andExpect(status().isBadRequest());
    mvc.perform(put("/api/idioms/i000/color").contentType(MediaType.APPLICATION_JSON).content("{\"color\":\"RED\"}"))
        .andExpect(status().isNotFound());
  }

  @Test
  void anIdiomCanBeMarkedImportantAndKeepsTheMarkAfterAnAnswer() throws Exception {
    mvc.perform(put("/api/idioms/i030/important").contentType(MediaType.APPLICATION_JSON).content("{\"important\":true}"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.important").value(true));
    mvc.perform(post("/api/idioms/choice/answer").contentType(MediaType.APPLICATION_JSON)
        .content("{\"idiomId\":\"i030\",\"answer\":\"i031\",\"durationSeconds\":3,\"clientRequestId\":\"idiom-important-1\"}"))
        .andExpect(status().isOk());
    mvc.perform(get("/api/idioms/progress"))
        .andExpect(jsonPath("$[?(@.idiomId=='i030')].important").value(true));
    mvc.perform(put("/api/idioms/i030/important").contentType(MediaType.APPLICATION_JSON).content("{\"important\":false}"))
        .andExpect(jsonPath("$.important").value(false));
    mvc.perform(put("/api/idioms/i000/important").contentType(MediaType.APPLICATION_JSON).content("{\"important\":true}"))
        .andExpect(status().isNotFound());
  }
}
