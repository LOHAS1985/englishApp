package com.example.backend.minimalpair;

import com.example.backend.minimalpair.MinimalPairBank.MinimalPair;
import com.example.backend.stats.StudyLogRepository;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.json.JsonMapper;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** 聞き分けのペアの形式チェックと、解答の記録 */
@SpringBootTest
@AutoConfigureMockMvc
class MinimalPairTests {

  private static final Path AUDIO_DIR = Path.of("..", "frontend", "public", "minimal-pairs");

  @Autowired
  private MockMvc mvc;
  @Autowired
  private StudyLogRepository studyLogs;

  private String body(String pairId, String spoken, String answer, String requestId) {
    return "{\"pairId\":\"" + pairId + "\",\"spoken\":\"" + spoken + "\",\"answer\":\"" + answer
        + "\",\"durationSeconds\":4,\"clientRequestId\":\"" + requestId + "\"}";
  }

  @Test
  void everyPairIsWellFormedAndHasAudio() {
    List<MinimalPair> all = new MinimalPairBank(JsonMapper.builder().build()).all();
    assertThat(all).hasSizeGreaterThanOrEqualTo(30);
    Set<String> ids = new HashSet<>();
    for (MinimalPair p : all) {
      assertThat(ids.add(p.id())).as(p.id() + " の重複").isTrue();
      assertThat(p.id()).matches("mp\\d{3}");
      assertThat(p.a()).as(p.id()).isNotBlank().isNotEqualToIgnoringCase(p.b());
      assertThat(p.ipaA()).as(p.id() + " ipaA").startsWith("/").endsWith("/");
      assertThat(p.ipaB()).as(p.id() + " ipaB").startsWith("/").endsWith("/");
      assertThat(p.ipaA()).as(p.id() + " 発音記号が同じ").isNotEqualTo(p.ipaB());
      assertThat(p.category()).as(p.id()).isNotBlank();
      assertThat(p.tipJa()).as(p.id()).isNotBlank();
      assertThat(p.exampleA()).as(p.id()).containsIgnoringCase(p.a());
      assertThat(p.exampleB()).as(p.id()).containsIgnoringCase(p.b());
      assertThat(p.exampleAJa()).as(p.id()).isNotBlank();
      assertThat(p.exampleBJa()).as(p.id()).isNotBlank();
      for (String side : List.of("a", "b")) {
        Path audio = AUDIO_DIR.resolve(p.id() + "-" + side + ".mp3");
        assertThat(audio).as("音声がありません。python scripts/audio/minimal-pairs.py を実行してください").exists();
        assertThat(audio.toFile().length()).as(audio + " が空").isPositive();
      }
    }
  }

  @Test
  void theSameSideIsCorrectAndLoggedOnce() throws Exception {
    long before = studyLogs.count();
    for (int i = 0; i < 2; i++) {
      mvc.perform(post("/api/minimal-pairs/answer").contentType(MediaType.APPLICATION_JSON)
          .content(body("mp001", "a", "a", "minimal-pair-test-1")))
          .andExpect(status().isOk())
          .andExpect(jsonPath("$.correct").value(true));
    }
    assertThat(studyLogs.count()).isEqualTo(before + 1);
  }

  @Test
  void theOtherSideIsWrong() throws Exception {
    mvc.perform(post("/api/minimal-pairs/answer").contentType(MediaType.APPLICATION_JSON)
        .content(body("mp001", "a", "b", "minimal-pair-test-2")))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.correct").value(false));
  }

  @Test
  void anUnknownPairIsNotFoundAndABadSideIsRejected() throws Exception {
    mvc.perform(post("/api/minimal-pairs/answer").contentType(MediaType.APPLICATION_JSON)
        .content(body("mp999", "a", "a", "minimal-pair-test-3")))
        .andExpect(status().isNotFound());
    mvc.perform(post("/api/minimal-pairs/answer").contentType(MediaType.APPLICATION_JSON)
        .content(body("mp001", "x", "a", "minimal-pair-test-4")))
        .andExpect(status().isBadRequest());
  }
}
