package com.example.backend.minimalpair;

import com.example.backend.minimalpair.MinimalPairBank.MinimalPair;
import com.example.backend.minimalpair.dto.MinimalPairAnswerRequest;
import com.example.backend.minimalpair.dto.MinimalPairAnswerResult;
import com.example.backend.stats.StudyLogService;
import org.springframework.http.ResponseEntity;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

/** 聞き分け。出題・採点は画面が同梱のペアで行い、ここは解答の記録(学習ログ)だけを受ける */
@RestController
@RequestMapping("/api/minimal-pairs")
public class MinimalPairController {

  /** 学習ログの形式。技能は listening として数え、経験値の規則(XpRules)と画面の形式名(exams.ts)で使う */
  static final String ITEM_TYPE = "minimal-pair";

  private final MinimalPairBank bank;
  private final StudyLogService studyLogService;

  public MinimalPairController(MinimalPairBank bank, StudyLogService studyLogService) {
    this.bank = bank;
    this.studyLogService = studyLogService;
  }

  @PostMapping("/answer")
  @Transactional
  public ResponseEntity<?> answer(@RequestBody MinimalPairAnswerRequest request) {
    MinimalPair pair = bank.findById(request.pairId() == null ? "" : request.pairId()).orElse(null);
    if (pair == null) {
      return ResponseEntity.status(404).body(Map.of("error", "聞き分けの問題が見つかりません。再度出題してください。"));
    }
    if (!MinimalPair.isSide(request.spoken()) || !MinimalPair.isSide(request.answer())) {
      return ResponseEntity.badRequest().body(Map.of("error", "読み上げた側と選んだ側は a か b で指定してください。"));
    }
    boolean correct = request.spoken().equals(request.answer());
    // 同じ clientRequestId の再送は、記録を追加せず採点結果だけ返す。同じ日の解き直しで経験値が重ならないよう、項目は「ペア+読み上げた側」
    if (!studyLogService.isRecorded(request.clientRequestId())) {
      studyLogService.log("listening", ITEM_TYPE, pair.id() + ":" + request.spoken(), correct ? 1 : 0, 1,
          request.durationSeconds(), request.clientRequestId(), StudyLogService.answeredAt(request.answeredAt()));
    }
    return ResponseEntity.ok(new MinimalPairAnswerResult(correct));
  }
}
