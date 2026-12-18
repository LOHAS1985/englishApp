package com.example.backend.shadowing;

import com.example.backend.common.GeminiApiClient;
import com.example.backend.dictation.DictationBank;
import com.example.backend.dictation.DictationGrader;
import com.example.backend.shadowing.dto.ShadowingFeedback;
import com.example.backend.stats.StudyLogRepository;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import java.util.Base64;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** シャドーイングの記録と、録音への AI のフィードバック(実際の Gemini には問い合わせない) */
@SpringBootTest(properties = "app.warmup=false")
@AutoConfigureMockMvc
class ShadowingApiTests {

  @Autowired
  private MockMvc mvc;
  @Autowired
  private DictationBank bank;
  @Autowired
  private ShadowingRecordRepository records;
  @Autowired
  private StudyLogRepository studyLogs;
  @MockitoBean
  private GeminiApiClient gemini;

  private static String answerBody(String setId, int index, String spoken, String requestId) {
    return "{\"setId\":\"" + setId + "\",\"sentenceIndex\":" + index + ",\"spoken\":\"" + spoken
        + "\",\"plays\":3,\"durationSeconds\":40,\"clientRequestId\":\"" + requestId + "\"}";
  }

  private static String feedbackBody(String setId, int index, String audio) {
    return "{\"setId\":\"" + setId + "\",\"sentenceIndex\":" + index + ",\"audioWavBase64\":\"" + audio + "\"}";
  }

  @Test
  void recordsOnceAndGradesBySpokenWords() throws Exception {
    var set = bank.all().get(0);
    String expected = set.sentences().get(0).text();
    long before = records.count();
    long logsBefore = studyLogs.count();
    for (int i = 0; i < 2; i++) {
      mvc.perform(post("/api/shadowing/answer").contentType(MediaType.APPLICATION_JSON)
          .content(answerBody(set.setId(), 0, expected.replace("\"", ""), "shadow-req-1")))
          .andExpect(status().isOk())
          .andExpect(jsonPath("$.totalWords").value(DictationGrader.words(expected).size()))
          .andExpect(jsonPath("$.correctWords").value(DictationGrader.words(expected).size()));
    }
    // 再送では記録を増やさない
    assertThat(records.count()).isEqualTo(before + 1);
    assertThat(studyLogs.count()).isEqualTo(logsBefore + 1);
  }

  @Test
  void rejectsUnknownSetOrSentenceWith404() throws Exception {
    mvc.perform(post("/api/shadowing/answer").contentType(MediaType.APPLICATION_JSON)
        .content(answerBody("l9999", 0, "x", "shadow-req-2")))
        .andExpect(status().isNotFound());
    var set = bank.all().get(0);
    mvc.perform(post("/api/shadowing/answer").contentType(MediaType.APPLICATION_JSON)
        .content(answerBody(set.setId(), set.sentences().size(), "x", "shadow-req-3")))
        .andExpect(status().isNotFound());
  }

  @Test
  void feedbackKeepsOnlyWordsFromTheSentenceAndClampsTheScore() throws Exception {
    var set = bank.all().get(0);
    String firstWord = DictationGrader.words(set.sentences().get(0).text()).get(0);
    when(gemini.generate(anyString(), any(GeminiApiClient.Audio.class), eq(ShadowingFeedback.class)))
        .thenReturn(new ShadowingFeedback(9, List.of(firstWord, "zzzunrelated", " "), "「" + firstWord + "」が聞き取りにくいです。", "語尾を軽く止める。"));

    String audio = Base64.getEncoder().encodeToString(new byte[] {1, 2, 3, 4});
    mvc.perform(post("/api/shadowing/feedback").contentType(MediaType.APPLICATION_JSON)
        .content(feedbackBody(set.setId(), 0, audio)))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.score").value(4))
        .andExpect(jsonPath("$.unclearWords.length()").value(1))
        .andExpect(jsonPath("$.unclearWords[0]").value(firstWord))
        .andExpect(jsonPath("$.tip").value("語尾を軽く止める。"));
  }

  @Test
  void feedbackRejectsMissingOrBrokenAudioBeforeCallingGemini() throws Exception {
    var set = bank.all().get(0);
    mvc.perform(post("/api/shadowing/feedback").contentType(MediaType.APPLICATION_JSON)
        .content(feedbackBody(set.setId(), 0, "")))
        .andExpect(status().isBadRequest());
    mvc.perform(post("/api/shadowing/feedback").contentType(MediaType.APPLICATION_JSON)
        .content(feedbackBody(set.setId(), 0, "***not base64***")))
        .andExpect(status().isBadRequest());
    mvc.perform(post("/api/shadowing/feedback").contentType(MediaType.APPLICATION_JSON)
        .content(feedbackBody("l9999", 0, "AAAA")))
        .andExpect(status().isBadRequest());
    verifyNoInteractions(gemini);
  }
}
