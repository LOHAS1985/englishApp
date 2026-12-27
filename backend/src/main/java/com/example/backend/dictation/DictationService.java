package com.example.backend.dictation;

import com.example.backend.config.CurrentUserProvider;
import com.example.backend.dictation.DictationBank.DictationSet;
import com.example.backend.dictation.DictationGrader.Score;
import com.example.backend.dictation.dto.DictationAnswerRequest;
import com.example.backend.dictation.dto.DictationAnswerResult;
import com.example.backend.dictation.dto.DictationHistoryItem;
import com.example.backend.stats.StudyLogService;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;

/** ディクテーションの採点し直しと記録(dictation_records と学習ログ) */
@Service
public class DictationService {

  /** 学習ログの形式。技能は listening として数え、経験値の規則(XpRules)と画面の形式名(exams.ts)で使う */
  static final String ITEM_TYPE = "dictation";
  /** 書き取った文の長さの上限(英文1文に対して十分な長さ。貼り付けの誤りで巨大な文を保存しない) */
  static final int MAX_TYPED = 1000;

  private final DictationBank bank;
  private final DictationRecordRepository repository;
  private final StudyLogService studyLogService;
  private final CurrentUserProvider currentUserProvider;

  public DictationService(DictationBank bank, DictationRecordRepository repository, StudyLogService studyLogService,
      CurrentUserProvider currentUserProvider) {
    this.bank = bank;
    this.repository = repository;
    this.studyLogService = studyLogService;
    this.currentUserProvider = currentUserProvider;
  }

  /** 対象の文が見つからないときは IllegalArgumentException */
  @Transactional
  public DictationAnswerResult answer(DictationAnswerRequest request) {
    DictationSet set = bank.findById(request.setId() == null ? "" : request.setId())
        .orElseThrow(() -> new IllegalArgumentException("ディクテーションの問題が見つかりません。再度出題してください。"));
    int index = request.sentenceIndex() == null ? -1 : request.sentenceIndex();
    if (index < 0 || index >= set.sentences().size()) {
      throw new IllegalArgumentException("ディクテーションの文が見つかりません。再度出題してください。");
    }
    String expected = set.sentences().get(index).text();
    String typed = request.typed() == null ? "" : request.typed().strip();
    if (typed.length() > MAX_TYPED) {
      typed = typed.substring(0, MAX_TYPED);
    }
    Score score = DictationGrader.grade(expected, typed, set.names());
    // 同じ clientRequestId の再送は、記録を追加せず採点結果だけ返す
    if (!studyLogService.isRecorded(request.clientRequestId())) {
      LocalDateTime at = StudyLogService.answeredAt(request.answeredAt());
      repository.save(new DictationRecord(currentUserProvider.getCurrentUserId(), set.setId(), index, expected, typed,
          score.correctWords(), score.totalWords(), request.plays() == null ? 0 : Math.max(0, request.plays()), at));
      // 経験値は1文を1問として数え、全語が合ったときを正解にする
      studyLogService.log("listening", ITEM_TYPE, set.setId() + ":" + index, score.allCorrect() ? 1 : 0, 1,
          request.durationSeconds(), request.clientRequestId(), at);
    }
    return new DictationAnswerResult(score.correctWords(), score.totalWords());
  }

  public List<DictationHistoryItem> history() {
    return repository.findTop100ByUserIdOrderByCreatedAtDescIdDesc(currentUserProvider.getCurrentUserId()).stream()
        .map(r -> new DictationHistoryItem(r.getSetId(), r.getSentenceIndex(), r.getExpected(), r.getTyped(),
            r.getCorrectWords(), r.getTotalWords(), r.getPlays(), r.getCreatedAt()))
        .toList();
  }
}
