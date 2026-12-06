package com.example.backend.reading;

import com.example.backend.common.PracticeRecordRepository;
import com.example.backend.common.QuestionSetBank.QuestionSet;
import com.example.backend.config.CurrentUserProvider;
import com.example.backend.review.ReviewService;
import com.example.backend.stats.StudyLogRepository;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;
import org.springframework.test.web.servlet.MockMvc;

import java.util.List;
import java.util.UUID;
import java.util.stream.Collectors;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.nullValue;
import static org.mockito.Mockito.doReturn;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** 読解の API: 採点と記録・再送で記録を重ねない・存在しない問題・復習するセットの選び方 */
@SpringBootTest(properties = "app.warmup=false")
@AutoConfigureMockMvc
class ReadingPracticeApiTests {

  @Autowired
  private MockMvc mvc;
  @Autowired
  private ReadingQuestionBank bank;
  @Autowired
  private PracticeRecordRepository records;
  @Autowired
  private StudyLogRepository studyLogs;
  @Autowired
  private CurrentUserProvider currentUserProvider;
  /** 復習日の判定だけ差し替える(共有のデータベースに、ほかのテストの復習が残っていても結果を決められるように) */
  @MockitoSpyBean
  private ReviewService reviewService;

  /** 設問が2問以上あるセット(正解と不正解を混ぜて確かめるため) */
  private QuestionSet set() {
    return bank.all().stream().filter(s -> s.questions().size() >= 2).findFirst().orElseThrow();
  }

  private static String answerBody(String setId, List<String> answers, String clientRequestId) {
    String joined = answers.stream().map(a -> "\"" + a + "\"").collect(Collectors.joining(","));
    return "{\"setId\":\"" + setId + "\",\"answers\":[" + joined + "],\"durationSeconds\":60"
        + (clientRequestId == null ? "" : ",\"clientRequestId\":\"" + clientRequestId + "\"") + "}";
  }

  @Test
  void correctAnswersAreScoredAndRecordedPerQuestion() throws Exception {
    QuestionSet s = set();
    // 小文字・前後の空白でも正解として扱う
    List<String> answers = s.questions().stream().map(q -> " " + q.answer().toLowerCase() + " ").toList();
    String requestId = "reading-api-" + UUID.randomUUID();
    long before = records.count();

    mvc.perform(post("/api/reading/practice/answer").contentType(MediaType.APPLICATION_JSON)
            .content(answerBody(s.id(), answers, requestId)))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.score").value(s.questions().size()))
        .andExpect(jsonPath("$.total").value(s.questions().size()))
        .andExpect(jsonPath("$.results.length()").value(s.questions().size()))
        .andExpect(jsonPath("$.results[0].correct").value(true))
        .andExpect(jsonPath("$.results[0].selected").value(s.questions().get(0).answer()))
        .andExpect(jsonPath("$.results[0].answer").value(s.questions().get(0).answer()))
        .andExpect(jsonPath("$.results[0].explanation").value(s.questions().get(0).explanation()))
        // 読解には台本が無い
        .andExpect(jsonPath("$.script").value(nullValue()));

    assertThat(records.count()).isEqualTo(before + s.questions().size());
    assertThat(studyLogs.existsByUserIdAndClientRequestId(currentUserProvider.getCurrentUserId(), requestId))
        .isTrue();
  }

  @Test
  void wrongAndMissingAnswersAreMarkedIncorrect() throws Exception {
    QuestionSet s = set();
    String first = s.questions().get(0).answer();
    String wrong = first.equals("A") ? "B" : "A";

    // 1問目だけ間違えて答え、残りは答えない(未解答は selected が空で不正解)
    mvc.perform(post("/api/reading/practice/answer").contentType(MediaType.APPLICATION_JSON)
            .content(answerBody(s.id(), List.of(wrong), null)))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.score").value(0))
        .andExpect(jsonPath("$.total").value(s.questions().size()))
        .andExpect(jsonPath("$.results[0].correct").value(false))
        .andExpect(jsonPath("$.results[0].selected").value(wrong))
        .andExpect(jsonPath("$.results[0].answer").value(first))
        .andExpect(jsonPath("$.results[1].correct").value(false))
        .andExpect(jsonPath("$.results[1].selected").value(""));
  }

  @Test
  void aResentAnswerWithTheSameRequestIdIsNotRecordedTwice() throws Exception {
    QuestionSet s = set();
    List<String> answers = s.questions().stream().map(q -> q.answer()).toList();
    String body = answerBody(s.id(), answers, "reading-api-" + UUID.randomUUID());
    long before = records.count();
    long logsBefore = studyLogs.count();

    mvc.perform(post("/api/reading/practice/answer").contentType(MediaType.APPLICATION_JSON).content(body))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.score").value(s.questions().size()));
    assertThat(records.count()).isEqualTo(before + s.questions().size());
    assertThat(studyLogs.count()).isEqualTo(logsBefore + 1);

    // 同じ送信の再送は、採点結果を返すだけで記録を足さない
    mvc.perform(post("/api/reading/practice/answer").contentType(MediaType.APPLICATION_JSON).content(body))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.score").value(s.questions().size()));
    assertThat(records.count()).isEqualTo(before + s.questions().size());
    assertThat(studyLogs.count()).isEqualTo(logsBefore + 1);
  }

  @Test
  void anUnknownSetIsNotFoundAndABrokenBodyIsRejected() throws Exception {
    long before = records.count();

    // 画面の方が新しい(問題を追加した直後)ことがあるので 404。画面は後で再送する
    mvc.perform(post("/api/reading/practice/answer").contentType(MediaType.APPLICATION_JSON)
            .content(answerBody("no-such-set", List.of("A"), null)))
        .andExpect(status().isNotFound())
        .andExpect(jsonPath("$.error").exists());
    mvc.perform(post("/api/reading/practice/answer").contentType(MediaType.APPLICATION_JSON)
            .content("{\"setId\":"))
        .andExpect(status().isBadRequest());

    assertThat(records.count()).isEqualTo(before);
  }

  @Test
  void reviewReturnsTheFirstDueSetThatIsInTheBankExceptTheExcludedOne() throws Exception {
    List<QuestionSet> all = bank.all();
    String a = all.get(0).id();
    String b = all.get(1).id();
    // 復習日の古い順。問題集から外れたセットは飛ばす
    doReturn(List.of("removed-set-1", a + "-2", b + "-1")).when(reviewService).dueIds("reading");

    mvc.perform(get("/api/reading/practice/review"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.setId").value(a));
    // 表示中のセットは除く(同じセットが続けて出ないように)
    mvc.perform(get("/api/reading/practice/review").param("exclude", a))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.setId").value(b));
  }

  @Test
  void reviewIsABadRequestWhenNothingIsDue() throws Exception {
    doReturn(List.of()).when(reviewService).dueIds("reading");

    mvc.perform(get("/api/reading/practice/review"))
        .andExpect(status().isBadRequest())
        .andExpect(jsonPath("$.error").value("今日の復習はすべて終わりました"));
  }
}
