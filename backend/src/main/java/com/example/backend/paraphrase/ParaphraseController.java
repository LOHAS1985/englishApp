package com.example.backend.paraphrase;

import com.example.backend.paraphrase.ParaphraseBank.Question;
import com.example.backend.paraphrase.dto.ParaphraseAnswerRequest;
import com.example.backend.paraphrase.dto.ParaphraseAnswerResult;
import com.example.backend.stats.StudyLogService;
import org.springframework.http.ResponseEntity;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;
import java.util.Set;

/** 言い換えドリル。出題・採点は画面が同梱の問題で行い、ここは解答の記録(学習ログ)だけを受ける */
@RestController
@RequestMapping("/api/paraphrase")
public class ParaphraseController {

  /** 学習ログの形式。技能は reading として数え、経験値の規則(XpRules)と画面の形式名(exams.ts)で使う */
  static final String ITEM_TYPE = "paraphrase";
  private static final Set<String> LETTERS = Set.of("A", "B", "C", "D");

  private final ParaphraseBank bank;
  private final StudyLogService studyLogService;

  public ParaphraseController(ParaphraseBank bank, StudyLogService studyLogService) {
    this.bank = bank;
    this.studyLogService = studyLogService;
  }

  @PostMapping("/answer")
  @Transactional
  public ResponseEntity<?> answer(@RequestBody ParaphraseAnswerRequest request) {
    Question question = bank.findById(request.questionId() == null ? "" : request.questionId()).orElse(null);
    if (question == null) {
      return ResponseEntity.status(404).body(Map.of("error", "言い換えの問題が見つかりません。再度出題してください。"));
    }
    String answer = request.answer() == null ? "" : request.answer().strip().toUpperCase();
    if (!LETTERS.contains(answer)) {
      return ResponseEntity.badRequest().body(Map.of("error", "選んだ選択肢は A〜D で指定してください。"));
    }
    boolean correct = answer.equals(question.answer());
    // 同じ clientRequestId の再送は、記録を追加せず採点結果だけ返す
    if (!studyLogService.isRecorded(request.clientRequestId())) {
      studyLogService.log("reading", ITEM_TYPE, question.id(), correct ? 1 : 0, 1, request.durationSeconds(),
          request.clientRequestId(), StudyLogService.answeredAt(request.answeredAt()));
    }
    return ResponseEntity.ok(new ParaphraseAnswerResult(correct));
  }
}
