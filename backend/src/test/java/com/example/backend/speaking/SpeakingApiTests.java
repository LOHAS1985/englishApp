package com.example.backend.speaking;

import com.example.backend.common.ExternalApiException;
import com.example.backend.common.GeminiApiClient;
import com.example.backend.common.PracticeRecordRepository;
import com.example.backend.speaking.SpeakingQuestionBank.SpeakingSet;
import com.example.backend.speaking.dto.SpeakingScoreResult;
import com.example.backend.speaking.dto.SpeakingScoreResult.Criterion;
import com.example.backend.stats.StudyLogRepository;
import com.jayway.jsonpath.JsonPath;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** スピーキングの API: 出題と出題の記録・模範解答を見た記録・AI 採点と履歴(実際の Gemini には問い合わせない) */
@SpringBootTest(properties = "app.warmup=false")
@AutoConfigureMockMvc
class SpeakingApiTests {

  @Autowired
  private MockMvc mvc;
  @Autowired
  private SpeakingQuestionBank bank;
  @Autowired
  private PracticeRecordRepository practiceRecords;
  @Autowired
  private SpeakingRecordRepository speakingRecords;
  @Autowired
  private StudyLogRepository studyLogs;
  @MockitoBean
  private GeminiApiClient gemini;

  private String setId() {
    return bank.ids().get(0);
  }

  private static String scoreBody(String setId, int part, String transcript) {
    return "{\"setId\":\"" + setId + "\",\"part\":" + part + ",\"transcript\":\"" + transcript
        + "\",\"speakingSeconds\":60}";
  }

  private static SpeakingScoreResult result(int content, int structure, int vocabulary, int grammar) {
    return new SpeakingScoreResult(new Criterion(content, "c"), new Criterion(structure, "s"),
        new Criterion(vocabulary, "v"), new Criterion(grammar, "g"), "A better answer.", 0);
  }

  @Test
  void aQuestionIsRecordedAsAskedAndAResumedQuestionIsNot() throws Exception {
    long before = practiceRecords.count();

    String body = mvc.perform(get("/api/speaking/question"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.id").exists())
        .andExpect(jsonPath("$.narrationSample").exists())
        .andExpect(jsonPath("$.questions[0].sampleAnswer").exists())
        .andReturn().getResponse().getContentAsString();
    String id = JsonPath.read(body, "$.id");
    assertThat(bank.findById(id)).isPresent();
    // 正誤が無いので、出題したことを記録して一巡するまで同じセットを出さない
    assertThat(practiceRecords.count()).isEqualTo(before + 1);

    // 下書きを復元するときは、前回のセットをそのまま返し、出題の記録は足さない
    mvc.perform(get("/api/speaking/question").param("resumeId", id))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.id").value(id));
    assertThat(practiceRecords.count()).isEqualTo(before + 1);
  }

  @Test
  void completingASetIsLoggedAndAnUnknownSetIsRejected() throws Exception {
    long before = studyLogs.count();

    mvc.perform(post("/api/speaking/complete").contentType(MediaType.APPLICATION_JSON)
            .content("{\"setId\":\"" + setId() + "\",\"durationSeconds\":120}"))
        .andExpect(status().isOk());
    assertThat(studyLogs.count()).isEqualTo(before + 1);

    mvc.perform(post("/api/speaking/complete").contentType(MediaType.APPLICATION_JSON)
            .content("{\"setId\":\"no-such-set\",\"durationSeconds\":120}"))
        .andExpect(status().isBadRequest())
        .andExpect(jsonPath("$.error").exists());
    assertThat(studyLogs.count()).isEqualTo(before + 1);
  }

  @Test
  void anAnswerIsScoredSavedAndShownFirstInTheHistory() throws Exception {
    // AI が範囲外の点数を返しても、各観点は 0〜4 点に収める(9 → 4)
    when(gemini.generate(anyString(), eq(SpeakingScoreResult.class))).thenReturn(result(9, 2, 3, 1));
    long before = speakingRecords.count();

    mvc.perform(post("/api/speaking/score").contentType(MediaType.APPLICATION_JSON)
            .content(scoreBody(setId(), 2, "I think so because it is useful.")))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.content.score").value(4))
        .andExpect(jsonPath("$.total").value(10))
        .andExpect(jsonPath("$.betterAnswer").value("A better answer."))
        // 録音を送っていないので、発音の目安は無い
        .andExpect(jsonPath("$.pronunciation").doesNotExist());
    assertThat(speakingRecords.count()).isEqualTo(before + 1);

    SpeakingSet set = bank.findById(setId()).orElseThrow();
    mvc.perform(get("/api/speaking/history"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$[0].setId").value(set.id()))
        .andExpect(jsonPath("$[0].title").value(set.title()))
        .andExpect(jsonPath("$[0].part").value(2))
        .andExpect(jsonPath("$[0].transcript").value("I think so because it is useful."))
        .andExpect(jsonPath("$[0].result.total").value(10));
  }

  @Test
  void invalidScoreRequestsAreRejectedWithoutCallingTheAi() throws Exception {
    long before = speakingRecords.count();

    for (String body : new String[] {
        scoreBody("no-such-set", 1, "Hello."),
        scoreBody(setId(), 1, "   "),
        scoreBody(setId(), 9, "Hello."),
        scoreBody(setId(), 1, "a".repeat(SpeakingService.MAX_TRANSCRIPT_CHARS + 1)),
        "{\"setId\":\"" + setId() + "\",\"part\":1,\"transcript\":\"Hello.\",\"audioWavBase64\":\"!!!not base64\"}" }) {
      mvc.perform(post("/api/speaking/score").contentType(MediaType.APPLICATION_JSON).content(body))
          .andExpect(status().isBadRequest())
          .andExpect(jsonPath("$.error").exists());
    }

    verifyNoInteractions(gemini);
    assertThat(speakingRecords.count()).isEqualTo(before);
  }

  @Test
  void aFailedAiScoringIsABadGatewayAndNothingIsSaved() throws Exception {
    when(gemini.generate(anyString(), eq(SpeakingScoreResult.class)))
        .thenThrow(new ExternalApiException("AI の採点に失敗しました", null));
    long before = speakingRecords.count();

    mvc.perform(post("/api/speaking/score").contentType(MediaType.APPLICATION_JSON)
            .content(scoreBody(setId(), 1, "One day, a man went out.")))
        .andExpect(status().isBadGateway())
        .andExpect(jsonPath("$.error").value("AI の採点に失敗しました"));
    assertThat(speakingRecords.count()).isEqualTo(before);
  }

  @Test
  void anIncompleteAiResultIsABadGatewayAndNothingIsSaved() throws Exception {
    when(gemini.generate(anyString(), eq(SpeakingScoreResult.class)))
        .thenReturn(new SpeakingScoreResult(new Criterion(1, "x"), null, null, null, null, 0));
    long before = speakingRecords.count();

    mvc.perform(post("/api/speaking/score").contentType(MediaType.APPLICATION_JSON)
            .content(scoreBody(setId(), 1, "One day, a man went out.")))
        .andExpect(status().isBadGateway());
    assertThat(speakingRecords.count()).isEqualTo(before);
  }
}
