package com.example.backend.listening;

import com.example.backend.common.PracticeRecordRepository;
import com.example.backend.common.QuestionSetBank.QuestionSet;
import com.example.backend.review.ReviewService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import java.util.stream.Collectors;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.not;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.doReturn;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.asyncDispatch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.request;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** リスニングの API: 採点と記録・台本と和訳の取得・音声の作成(実際の音声合成は呼ばない)・復習するセットの選び方 */
@SpringBootTest(properties = "app.warmup=false")
@AutoConfigureMockMvc
class ListeningApiTests {

  @Autowired
  private MockMvc mvc;
  @Autowired
  private ListeningQuestionBank bank;
  @Autowired
  private PracticeRecordRepository records;
  /** 音声の作成(edge-tts・ffmpeg)は外部のスクリプトを呼ぶので差し替える */
  @MockitoBean
  private TtsService ttsService;
  /** 復習日の判定だけ差し替える(共有のデータベースに、ほかのテストの復習が残っていても結果を決められるように) */
  @MockitoSpyBean
  private ReviewService reviewService;

  /** 台本と和訳がそろった、会話形式のセット */
  private QuestionSet set() {
    return bank.all().stream()
        .filter(s -> s.script() != null && s.translation() != null && !s.type().startsWith("toeic-part1")
            && !s.type().startsWith("toeic-part2"))
        .findFirst().orElseThrow();
  }

  private QuestionSet setOfType(String type) {
    return bank.all().stream().filter(s -> s.type().equals(type)).findFirst().orElseThrow();
  }

  private static String answerBody(QuestionSet set, String clientRequestId) {
    String joined = set.questions().stream().map(q -> "\"" + q.answer() + "\"").collect(Collectors.joining(","));
    return "{\"setId\":\"" + set.id() + "\",\"answers\":[" + joined + "],\"durationSeconds\":45"
        + ",\"clientRequestId\":\"" + clientRequestId + "\"}";
  }

  @Test
  void correctAnswersAreScoredOnceAndTheScriptIsReturnedWithTheResult() throws Exception {
    QuestionSet s = set();
    String body = answerBody(s, "listening-api-" + UUID.randomUUID());
    long before = records.count();

    mvc.perform(post("/api/listening/practice/answer").contentType(MediaType.APPLICATION_JSON).content(body))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.score").value(s.questions().size()))
        .andExpect(jsonPath("$.total").value(s.questions().size()))
        .andExpect(jsonPath("$.results[0].correct").value(true))
        // 解答後は台本と和訳を見せる
        .andExpect(jsonPath("$.script").value(s.script()))
        .andExpect(jsonPath("$.translation").value(s.translation()));
    assertThat(records.count()).isEqualTo(before + s.questions().size());

    // 同じ送信の再送は、採点結果を返すだけで記録を足さない
    mvc.perform(post("/api/listening/practice/answer").contentType(MediaType.APPLICATION_JSON).content(body))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.score").value(s.questions().size()));
    assertThat(records.count()).isEqualTo(before + s.questions().size());
  }

  @Test
  void aSingleQuestionOfASetIsScoredAndRecordedAlone() throws Exception {
    QuestionSet s = setOfType("toeic-part2");
    String answer = s.questions().get(0).answer();
    String body = "{\"setId\":\"" + s.id() + "\",\"answers\":[\"" + answer + "\"],\"questionNo\":1"
        + ",\"clientRequestId\":\"listening-api-" + UUID.randomUUID() + "\"}";
    long before = records.count();

    mvc.perform(post("/api/listening/practice/answer-question").contentType(MediaType.APPLICATION_JSON).content(body))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.score").value(1))
        .andExpect(jsonPath("$.total").value(1));
    assertThat(records.count()).isEqualTo(before + 1);

    // 設問番号が無いと、全問の解答と取り違えないように断る
    mvc.perform(post("/api/listening/practice/answer-question").contentType(MediaType.APPLICATION_JSON)
            .content("{\"setId\":\"" + s.id() + "\",\"answers\":[\"A\"]}"))
        .andExpect(status().isBadRequest());
    assertThat(records.count()).isEqualTo(before + 1);
  }

  @Test
  void anUnknownSetIsRejectedOnEveryEndpoint() throws Exception {
    long before = records.count();

    // 解答は 404(画面の方が新しいことがあるので、画面は後で再送する)
    mvc.perform(post("/api/listening/practice/answer").contentType(MediaType.APPLICATION_JSON)
            .content("{\"setId\":\"no-such-set\",\"answers\":[\"A\"]}"))
        .andExpect(status().isNotFound());
    // 台本・和訳・音声は 400
    mvc.perform(get("/api/listening/practice/no-such-set/script")).andExpect(status().isBadRequest());
    mvc.perform(get("/api/listening/practice/no-such-set/reveal")).andExpect(status().isBadRequest());
    mvc.perform(post("/api/listening/practice/no-such-set/audio"))
        .andExpect(status().isBadRequest())
        .andExpect(jsonPath("$.error").exists());

    assertThat(records.count()).isEqualTo(before);
    verifyNoInteractions(ttsService);
  }

  @Test
  void revealReturnsTheScriptAndTheTranslation() throws Exception {
    QuestionSet s = set();

    mvc.perform(get("/api/listening/practice/" + s.id() + "/reveal"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.script").value(s.script()))
        .andExpect(jsonPath("$.translation").value(s.translation()));
  }

  @Test
  void scriptReturnsOnlyTheScriptForTheBrowserSpeech() throws Exception {
    QuestionSet s = set();

    mvc.perform(get("/api/listening/practice/" + s.id() + "/script"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.script").value(s.script()))
        // 和訳は解答後の /reveal だけで渡す
        .andExpect(jsonPath("$.translation").doesNotExist());
  }

  @Test
  void audioOnlyTypesGetAScriptBuiltFromTheQuestionsAndChoices() throws Exception {
    // TOEIC Part 1・2 は問いかけと選択肢を音声だけで出すので、読み上げ用の台本は設問から組み立てる
    QuestionSet part1 = setOfType(ListeningQuestionBank.TOEIC_PART1);
    mvc.perform(get("/api/listening/practice/" + part1.id() + "/script"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.script").value(containsString(
            "Narrator: (A) " + part1.questions().get(0).choices().get(0))));

    QuestionSet part2 = setOfType(ListeningQuestionBank.TOEIC_PART2);
    mvc.perform(get("/api/listening/practice/" + part2.id() + "/script"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.script").value(containsString("(A) " + part2.questions().get(0).choices().get(0))))
        .andExpect(jsonPath("$.script").value(containsString(part2.questions().get(0).question())));
  }

  @Test
  void audioReturnsTheSynthesizedUrl() throws Exception {
    QuestionSet s = set();
    when(ttsService.synthesizeAsync(anyString(), anyString()))
        .thenReturn(CompletableFuture.completedFuture(Map.<String, Object>of("audioUrl", "/audio/test.mp3")));

    MvcResult started = mvc.perform(post("/api/listening/practice/" + s.id() + "/audio"))
        .andExpect(request().asyncStarted())
        .andReturn();
    mvc.perform(asyncDispatch(started))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.audioUrl").value("/audio/test.mp3"));
    // 台本とセットの ID で音声を作る
    verify(ttsService).synthesizeAsync(s.script(), s.id());
  }

  @Test
  void aFailedSynthesisReturnsAFixedMessageWithoutTheDetails() throws Exception {
    QuestionSet s = set();
    when(ttsService.synthesizeAsync(any(), any()))
        .thenReturn(CompletableFuture.failedFuture(new IllegalStateException("C:\\secret\\generate_tts.py failed")));

    MvcResult started = mvc.perform(post("/api/listening/practice/" + s.id() + "/audio"))
        .andExpect(request().asyncStarted())
        .andReturn();
    // 詳しい原因(実行場所のパスなど)は画面に返さない
    mvc.perform(asyncDispatch(started))
        .andExpect(status().isInternalServerError())
        .andExpect(jsonPath("$.error").value("音声を作成できませんでした。ブラウザの読み上げで再生します"))
        .andExpect(jsonPath("$.error").value(not(containsString("secret"))));
  }

  @Test
  void reviewReturnsADueSetExceptTheExcludedOneAndFailsWhenNoneIsLeft() throws Exception {
    List<QuestionSet> all = bank.all();
    String a = all.get(0).id();
    String b = all.get(1).id();
    doReturn(List.of(a + "-1", "removed-set-2", b + "-3")).when(reviewService).dueIds("listening");

    mvc.perform(get("/api/listening/practice/review"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.setId").value(a));
    mvc.perform(get("/api/listening/practice/review").param("exclude", a))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.setId").value(b));

    doReturn(List.of()).when(reviewService).dueIds("listening");
    mvc.perform(get("/api/listening/practice/review"))
        .andExpect(status().isBadRequest())
        .andExpect(jsonPath("$.error").value("今日の復習はすべて終わりました"));
  }
}
