package com.example.backend.mock;

import com.example.backend.common.QuestionSetBank.QuestionSet;
import com.example.backend.listening.ListeningQuestionBank;
import com.example.backend.mock.dto.MockExamView;
import com.example.backend.mock.dto.MockExamView.Item;
import com.example.backend.mock.dto.MockHistoryItem;
import com.example.backend.mock.dto.MockResult;
import com.example.backend.mock.dto.MockSubmit;
import com.example.backend.stats.StudyLogService;
import com.example.backend.vocab.VocabQuestionBank;
import com.example.backend.writing.WritingService;
import com.example.backend.writing.dto.ScoreRequest;
import com.example.backend.writing.dto.ScoreResult;
import com.example.backend.reading.ReadingQuestionBank;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;

import java.util.ArrayList;
import java.util.List;
import java.util.Random;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/** 英検準1級の模試の提出: 語彙・長文・リスニングは正答率、ライティングは AI の採点(失敗しても他は採点する) */
@SpringBootTest(properties = "app.warmup=false")
class EikenMockSubmitTests {

  @Autowired
  private MockExamService service;
  @Autowired
  private VocabQuestionBank vocabBank;
  @Autowired
  private ReadingQuestionBank readingBank;
  @Autowired
  private ListeningQuestionBank listeningBank;

  @MockitoBean
  private WritingService writingService;
  @MockitoSpyBean
  private StudyLogService studyLog;

  private static ScoreResult scored(int total) {
    ScoreResult r = new ScoreResult();
    r.setTotal(total);
    return r;
  }

  private MockSubmit submission(List<String> essays) {
    MockExamView view = service.generateEiken(new Random(7));
    List<MockSubmit.Section> sections = new ArrayList<>();
    for (MockExamView.Section section : view.sections()) {
      List<MockSubmit.Answer> answers = new ArrayList<>();
      int essay = 0;
      for (Item item : section.items()) {
        if (item.feature().equals("writing")) {
          answers.add(new MockSubmit.Answer("writing", item.id(), List.of(essays.get(essay++))));
        } else if (item.feature().equals("vocab")) {
          // 正解を送る
          String correct = vocabBank.findById(item.id()).orElseThrow().answer();
          answers.add(new MockSubmit.Answer("vocab", item.id(), List.of(correct)));
        } else {
          // 設問ごとに正解を送る(長文・リスニング)
          QuestionSet set = ("listening".equals(item.feature()) ? listeningBank : readingBank).findById(item.id())
              .orElseThrow();
          answers.add(new MockSubmit.Answer(item.feature(), item.id(),
              set.questions().stream().map(q -> q.answer()).toList()));
        }
      }
      sections.add(new MockSubmit.Section(section.skill(), 1200, answers));
    }
    return new MockSubmit("eiken", sections);
  }

  @Test
  void eikenResultIsScoredByPercentAndWritingIsGradedByTheAi() {
    when(writingService.scoreAnswer(any(ScoreRequest.class))).thenReturn(scored(12));

    MockResult result = service.submit(submission(List.of("A summary.", "An essay.")));

    assertThat(result.exam()).isEqualTo("eiken");
    // 全問正解なので、正答率は 100%、目安は 70%
    assertThat(result.reading().correct()).isEqualTo(result.reading().total());
    assertThat(result.reading().total()).isEqualTo(18 + 6 + 7);
    assertThat(result.listening().total()).isEqualTo(29);
    assertThat(result.reading().estimated()).isEqualTo(100);
    assertThat(result.reading().target()).isEqualTo(70);
    assertThat(result.estimatedTotal()).isEqualTo(100);
    assertThat(result.writing()).hasSize(2).allSatisfy(w -> {
      assertThat(w.scored()).isTrue();
      assertThat(w.score()).isEqualTo(12);
      assertThat(w.max()).isEqualTo(16);
    });
    // 学習ログは区切りごとに1行。形式は英検の模試
    verify(studyLog).logSession(eq("reading"), eq("eiken-mock"), any(), eq(31), eq(31), eq(1200));
    verify(studyLog).logSession(eq("listening"), eq("eiken-mock"), any(), eq(29), eq(29), eq(1200));

    List<MockHistoryItem> eiken = service.history("eiken");
    assertThat(eiken).isNotEmpty();
    assertThat(eiken.get(0).exam()).isEqualTo("eiken");
    assertThat(eiken.get(0).writingScore()).isEqualTo(24);
    assertThat(eiken.get(0).writingMax()).isEqualTo(32);
    // TOEIC の推移には混ぜない
    assertThat(service.history("toeic")).noneMatch(h -> h.id() == result.id());
  }

  @Test
  void aFailedWritingScoreDoesNotStopTheOtherSectionsAndIsLeftOutOfTheTotal() {
    when(writingService.scoreAnswer(any(ScoreRequest.class)))
        .thenReturn(scored(10))
        .thenThrow(new IllegalStateException("AI down"));

    MockResult result = service.submit(submission(List.of("A summary.", "An essay.")));

    assertThat(result.reading().total()).isEqualTo(31);
    assertThat(result.writing()).hasSize(2);
    assertThat(result.writing().stream().filter(w -> !w.scored())).hasSize(1)
        .allSatisfy(w -> assertThat(w.note()).contains("採点できませんでした"));
    // 履歴の合計は、採点できた1題だけ(満点も1題分)
    MockHistoryItem saved = service.history("eiken").stream().filter(h -> h.id() == result.id()).findFirst().orElseThrow();
    assertThat(saved.writingMax()).isEqualTo(16);
  }

  @Test
  void anEmptyEssayScoresZeroWithoutCallingTheAi() {
    when(writingService.scoreAnswer(any(ScoreRequest.class))).thenReturn(scored(8));

    MockResult result = service.submit(submission(List.of("", "  ")));

    assertThat(result.writing()).allSatisfy(w -> {
      assertThat(w.scored()).isTrue();
      assertThat(w.score()).isZero();
      assertThat(w.note()).contains("答案がありません");
    });
    org.mockito.Mockito.verifyNoInteractions(writingService);
  }
}
