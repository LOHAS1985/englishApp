package com.example.backend.stats;

import com.example.backend.common.PracticeRecord;
import com.example.backend.common.PracticeRecordRepository;
import com.example.backend.common.QuestionSetBank.QuestionSet;
import com.example.backend.config.CurrentUserProvider;
import com.example.backend.listening.ListeningQuestionBank;
import com.example.backend.stats.dto.DifficultyItem;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;

import static org.assertj.core.api.Assertions.assertThat;

/** 難易度レベル別の成績: 問題集の設問数と、解いた設問の正誤をレベルごとに数える */
@SpringBootTest
class DifficultyStatsTests {

  @Autowired
  private DifficultyStatsService service;
  @Autowired
  private ListeningQuestionBank listeningBank;
  @Autowired
  private PracticeRecordRepository records;
  @Autowired
  private CurrentUserProvider currentUserProvider;

  private DifficultyItem.Level level(String type, int level) {
    return service.summary().items().stream().filter(i -> i.type().equals(type)).findFirst().orElseThrow()
        .levels().get(level - 1);
  }

  @Test
  void countsAnswersByTheDifficultyOfEachQuestion() {
    // Part 3 はセットと設問で難易度が違うことがあるので、設問の値で数えることを確かめられる
    QuestionSet set = listeningBank.all().stream()
        .filter(s -> "toeic-part3".equals(s.type()))
        .filter(s -> s.questions().get(0).difficulty() != null
            && s.questions().get(0).difficulty() != listeningBank.difficulty(s.id()))
        .findFirst().orElseThrow();
    int level = set.questions().get(0).difficulty();
    DifficultyItem.Level before = level("toeic-part3", level);
    DifficultyItem.Level beforeSet = level("toeic-part3", listeningBank.difficulty(set.id()));

    records.save(new PracticeRecord(currentUserProvider.getCurrentUserId(), "listening", set.id(), 1, "A", true));

    assertThat(level("toeic-part3", level).answered()).isEqualTo(before.answered() + 1);
    assertThat(level("toeic-part3", level).correct()).isEqualTo(before.correct() + 1);
    assertThat(level("toeic-part3", listeningBank.difficulty(set.id())).answered()).isEqualTo(beforeSet.answered());
  }

  @Test
  void anAnswerToARemovedSetIsReportedAsUncounted() {
    int before = service.summary().uncounted();

    records.save(new PracticeRecord(currentUserProvider.getCurrentUserId(), "listening", "l0000", 1, "A", true));

    assertThat(service.summary().uncounted()).isEqualTo(before + 1);
  }

  /** 画面は5件を順に並べるので、問題がないレベルも省かない */
  @Test
  void everyRowHasFiveLevels() {
    assertThat(service.summary().items()).isNotEmpty()
        .allSatisfy(i -> assertThat(i.levels()).extracting(DifficultyItem.Level::level).containsExactly(1, 2, 3, 4, 5));
  }
}
