package com.example.backend.idiom;

import com.example.backend.common.PracticeRecord;
import com.example.backend.common.PracticeRecordRepository;
import com.example.backend.config.CurrentUserProvider;
import com.example.backend.idiom.IdiomBank.Idiom;
import com.example.backend.stats.StudyLogService;
import org.springframework.http.ResponseEntity;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.time.Instant;
import java.time.LocalDateTime;
import java.util.Map;

/**
 * イディオムの練習(4択=意味を選ぶ、穴埋め=語句を入力)の解答記録。
 * 問題は画面が一覧(同梱)から作るので、ここでは解答を採点して記録する(解答記録・学習ログ。技能は語彙)。
 */
@RestController
@RequestMapping("/api/idiom")
public class IdiomController {

  static final String FEATURE = "idiom";

  /**
   * @param idiomId  出題したイディオムの ID
   * @param kind     "choice"(answer は選んだ意味の持ち主のイディオム ID)か "fill"(answer は入力した語句)
   * @param answer   答え。「答えを見る」のときは空
   */
  public record AnswerRequest(String idiomId, String kind, String answer, Integer durationSeconds,
      String clientRequestId, Instant answeredAt) {
  }

  public record AnswerResult(boolean correct, String phrase) {
  }

  private final IdiomBank bank;
  private final PracticeRecordRepository recordRepository;
  private final CurrentUserProvider currentUserProvider;
  private final StudyLogService studyLogService;

  public IdiomController(IdiomBank bank, PracticeRecordRepository recordRepository,
      CurrentUserProvider currentUserProvider, StudyLogService studyLogService) {
    this.bank = bank;
    this.recordRepository = recordRepository;
    this.currentUserProvider = currentUserProvider;
    this.studyLogService = studyLogService;
  }

  /** 解答記録と学習ログを1つのトランザクションにする(一部だけ保存されて再送で重複するのを防ぐ) */
  @PostMapping("/answer")
  @Transactional
  public ResponseEntity<?> answer(@RequestBody AnswerRequest request) {
    Idiom idiom = request.idiomId() == null ? null : bank.findById(request.idiomId()).orElse(null);
    boolean choice = "choice".equals(request.kind());
    if (idiom == null || (!choice && !"fill".equals(request.kind()))) {
      return ResponseEntity.status(404).body(Map.of("error", "問題が見つかりません。再度出題してください。"));
    }
    String answer = request.answer() == null ? "" : request.answer();
    boolean correct = choice
        ? idiom.id().equals(answer.trim())
        : !answer.isBlank() && IdiomBank.normalize(answer).equals(IdiomBank.normalize(idiom.phrase()));
    // 同じ clientRequestId の再送は、記録を追加せず採点結果だけ返す
    if (!studyLogService.isRecorded(request.clientRequestId())) {
      LocalDateTime answeredAt = StudyLogService.answeredAt(request.answeredAt());
      String itemId = idiom.id() + ":" + request.kind();
      // selected_choice は1文字の列なので、選んだ答え(イディオムの ID や入力した語句)は入れない(正誤だけ記録する)
      recordRepository.save(new PracticeRecord(currentUserProvider.getCurrentUserId(), FEATURE, itemId, 1, null,
          correct));
      studyLogService.log("vocab", "idiom-" + request.kind(), itemId, correct ? 1 : 0, 1, request.durationSeconds(),
          request.clientRequestId(), answeredAt);
    }
    return ResponseEntity.ok(new AnswerResult(correct, idiom.phrase()));
  }
}
