package com.example.backend.idiom;

import com.example.backend.common.PracticeRecordRepository;
import com.example.backend.idiom.IdiomBank.Idiom;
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

/** イディオムの練習の解答 API: 採点・記録・再送の扱い(本番構成でも通る) */
@SpringBootTest(properties = "app.warmup=false")
@AutoConfigureMockMvc
class IdiomApiTests {

  @Autowired
  private MockMvc mvc;
  @Autowired
  private IdiomBank bank;
  @Autowired
  private PracticeRecordRepository records;

  private Idiom idiom() {
    return bank.all().get(0);
  }

  private String body(String kind, String answer, String requestId) {
    return "{\"idiomId\":\"" + idiom().id() + "\",\"kind\":\"" + kind + "\",\"answer\":\"" + answer
        + "\",\"durationSeconds\":5,\"clientRequestId\":\"" + requestId + "\"}";
  }

  @Test
  void aChoiceIsCorrectWhenTheChosenMeaningBelongsToTheIdiom() throws Exception {
    mvc.perform(post("/api/idiom/answer").contentType(MediaType.APPLICATION_JSON)
            .content(body("choice", idiom().id(), "idiom-choice-ok")))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.correct").value(true))
        .andExpect(jsonPath("$.phrase").value(idiom().phrase()));
    mvc.perform(post("/api/idiom/answer").contentType(MediaType.APPLICATION_JSON)
            .content(body("choice", "i999", "idiom-choice-ng")))
        .andExpect(jsonPath("$.correct").value(false));
  }

  @Test
  void aTypedPhraseIgnoresCaseAndSpacingButNotSpelling() throws Exception {
    String phrase = idiom().phrase();
    mvc.perform(post("/api/idiom/answer").contentType(MediaType.APPLICATION_JSON)
            .content(body("fill", "  " + phrase.toUpperCase().replace(" ", "  ") + ". ", "idiom-fill-ok")))
        .andExpect(jsonPath("$.correct").value(true));
    mvc.perform(post("/api/idiom/answer").contentType(MediaType.APPLICATION_JSON)
            .content(body("fill", phrase + "x", "idiom-fill-ng")))
        .andExpect(jsonPath("$.correct").value(false));
    mvc.perform(post("/api/idiom/answer").contentType(MediaType.APPLICATION_JSON)
            .content(body("fill", "", "idiom-fill-empty")))
        .andExpect(jsonPath("$.correct").value(false));
  }

  @Test
  void aResentAnswerIsNotRecordedTwice() throws Exception {
    long before = records.count();
    for (int i = 0; i < 2; i++) {
      mvc.perform(post("/api/idiom/answer").contentType(MediaType.APPLICATION_JSON)
              .content(body("choice", idiom().id(), "idiom-resend")))
          .andExpect(status().isOk());
    }
    assertThat(records.count()).isEqualTo(before + 1);
  }

  @Test
  void anUnknownIdiomOrKindIsNotFound() throws Exception {
    mvc.perform(post("/api/idiom/answer").contentType(MediaType.APPLICATION_JSON)
            .content("{\"idiomId\":\"nope\",\"kind\":\"choice\",\"answer\":\"\"}"))
        .andExpect(status().isNotFound());
    mvc.perform(post("/api/idiom/answer").contentType(MediaType.APPLICATION_JSON)
            .content(body("other", "", "idiom-kind")))
        .andExpect(status().isNotFound());
  }
}
