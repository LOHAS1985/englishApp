package com.example.backend.stats;

import com.example.backend.common.PracticeRecord;
import com.example.backend.common.PracticeRecordRepository;
import com.example.backend.config.CurrentUserProvider;
import com.example.backend.level.LevelService;
import com.example.backend.level.dto.LevelSummary;
import com.example.backend.stats.dto.WeaknessItem;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.clearInvocations;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;

/** レベル・弱点分析は、記録が増えるまでは全件を読み直さず、増えたら計算し直す */
// 本番プロファイル(CI の2回目)では、起動後に WarmUp が別スレッドで解答履歴などを読みに行き、
// 「読み直していない」ことを呼び出し回数で確かめるこのテストと重なって失敗することがあるので止める
@SpringBootTest(properties = "app.warmup=false")
class SummaryCacheTests {

  @Autowired
  private LevelService levelService;
  @Autowired
  private WeaknessService weaknessService;
  @Autowired
  private StatsService statsService;
  @Autowired
  private StudyLogService studyLogService;
  @Autowired
  private PracticeRecordRepository practiceRecordRepository;
  @Autowired
  private CurrentUserProvider currentUserProvider;

  @MockitoSpyBean
  private StudyLogRepository studyLogRepository;
  @MockitoSpyBean
  private com.example.backend.grammar.GrammarRecordRepository grammarRecordRepository;

  @Test
  void levelIsNotRecalculatedUntilANewStudyLogArrives() {
    levelService.summary();
    clearInvocations(studyLogRepository);

    LevelSummary again = levelService.summary();
    verify(studyLogRepository, times(0)).findByUserIdOrderByIdAsc(currentUserProvider.getCurrentUserId());

    // 他のテスト(AnswerIdempotencyTests など)と同じ ID だと、実行順によって「同じ日の解き直し」になり経験値が増えないので、
    // このテストだけが使う ID にする(問題集に無い ID は標準の難易度として扱われる)
    studyLogService.log("grammar", "toeic-part5", "g-cache-test", 1, 1, 60);
    LevelSummary updated = levelService.summary();
    verify(studyLogRepository, times(1)).findByUserIdOrderByIdAsc(currentUserProvider.getCurrentUserId());

    // 解答と学習時間の分だけ経験値が増える(古い結果を返していない)
    assertThat(updated.totalXp()).isGreaterThan(again.totalXp());
  }

  @Test
  void weaknessIsNotRecalculatedUntilANewAnswerArrives() {
    Long userId = currentUserProvider.getCurrentUserId();
    List<WeaknessItem> before = weaknessService.summary();
    clearInvocations(grammarRecordRepository);

    // 変化が無ければ、全件を読み直さない
    assertThat(weaknessService.summary()).isEqualTo(before);
    verify(grammarRecordRepository, times(0)).answersNewestFirst(userId);

    // 語彙の解答が増えたら計算し直し、結果に反映する(文法は問題文などを読まず、問題ID・正誤だけを読む)
    practiceRecordRepository.save(new PracticeRecord(userId, "vocab", "v0001", 1, "A", false));
    List<WeaknessItem> after = weaknessService.summary();
    verify(grammarRecordRepository, times(1)).answersNewestFirst(userId);
    verify(grammarRecordRepository, times(0)).findByUserIdOrderByIdDesc(userId);
    assertThat(after.stream().mapToInt(WeaknessItem::total).sum())
        .isEqualTo(before.stream().mapToInt(WeaknessItem::total).sum() + 1);
  }

  @Test
  void statsAreNotReadAgainUntilANewStudyLogArrives() {
    Long userId = currentUserProvider.getCurrentUserId();
    int before = statsService.summary().today().sessions();
    clearInvocations(studyLogRepository);

    // 変化が無ければ、学習ログを読み直さない
    assertThat(statsService.summary().today().sessions()).isEqualTo(before);
    verify(studyLogRepository, times(0)).findByUserIdAndCreatedAtGreaterThanEqual(eq(userId), any());

    // 学習ログが増えたらすぐ読み直し、結果に反映する
    studyLogService.log("grammar", "toeic-part5", "g-stats-cache-test", 1, 1, 60);
    assertThat(statsService.summary().today().sessions()).isEqualTo(before + 1);
    verify(studyLogRepository, times(1)).findByUserIdAndCreatedAtGreaterThanEqual(eq(userId), any());
  }
}
