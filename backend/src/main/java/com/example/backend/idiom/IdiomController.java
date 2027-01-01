package com.example.backend.idiom;

import com.example.backend.idiom.IdiomBank.Idiom;
import com.example.backend.idiom.dto.IdiomChoiceAnswerRequest;
import com.example.backend.idiom.dto.IdiomColorRequest;
import com.example.backend.idiom.dto.IdiomFillAnswerRequest;
import com.example.backend.idiom.dto.IdiomFillAnswerResult;
import com.example.backend.idiom.dto.IdiomHistoryItem;
import com.example.backend.idiom.dto.UserIdiomRequest;
import com.example.backend.stats.StudyLogService;
import org.springframework.http.ResponseEntity;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.Map;

/**
 * イディオムの解答の記録(学習ログ)・色・利用者が追加した語句。出題・採点は画面が行う
 * (同梱の一覧は画面に入っている。追加分だけをここから返す)
 */
@RestController
@RequestMapping("/api/idioms")
public class IdiomController {

  /** 学習ログの形式。技能は vocab として数え、経験値の規則(XpRules)と画面の形式名(exams.ts)で使う */
  static final String ITEM_TYPE = "idiom-fill";

  private final UserIdiomService userIdiomService;
  private final StudyLogService studyLogService;
  private final IdiomProgressService progressService;
  private final IdiomHistoryService historyService;

  public IdiomController(UserIdiomService userIdiomService, StudyLogService studyLogService, IdiomProgressService progressService,
      IdiomHistoryService historyService) {
    this.progressService = progressService;
    this.historyService = historyService;
    this.userIdiomService = userIdiomService;
    this.studyLogService = studyLogService;
  }

  @PostMapping("/fill/answer")
  @Transactional
  public ResponseEntity<?> answerFill(@RequestBody IdiomFillAnswerRequest request) {
    Idiom idiom = userIdiomService.findById(request.idiomId()).orElse(null);
    if (idiom == null) {
      return ResponseEntity.status(404).body(Map.of("error", "イディオムが見つかりません。再度出題してください。"));
    }
    boolean correct = idiom.matches(request.answer());
    // 同じ clientRequestId の再送は、記録を追加せず採点結果だけ返す
    if (!studyLogService.isRecorded(request.clientRequestId())) {
      studyLogService.log("vocab", ITEM_TYPE, idiom.id(), correct ? 1 : 0, 1, request.durationSeconds(),
          request.clientRequestId(), StudyLogService.answeredAt(request.answeredAt()));
      progressService.record(idiom.id(), correct);
    }
    return ResponseEntity.ok(new IdiomFillAnswerResult(correct, idiom.blank()));
  }

  /** 日本語訳を選ぶ4択。選んだ訳が、出題したイディオム自身の訳なら正解(answer は選んだ訳のイディオム ID) */
  @PostMapping("/choice/answer")
  @Transactional
  public ResponseEntity<?> answerChoice(@RequestBody IdiomChoiceAnswerRequest request) {
    Idiom idiom = userIdiomService.findById(request.idiomId()).orElse(null);
    if (idiom == null) {
      return ResponseEntity.status(404).body(Map.of("error", "イディオムが見つかりません。再度出題してください。"));
    }
    boolean correct = idiom.id().equals(request.answer());
    if (!studyLogService.isRecorded(request.clientRequestId())) {
      studyLogService.log("vocab", "idiom-choice", idiom.id(), correct ? 1 : 0, 1, request.durationSeconds(),
          request.clientRequestId(), StudyLogService.answeredAt(request.answeredAt()));
      progressService.record(idiom.id(), correct);
    }
    return ResponseEntity.ok(new IdiomFillAnswerResult(correct, idiom.id()));
  }

  /** 利用者が追加した語句(追加した順) */
  @GetMapping("/mine")
  public List<Idiom> mine() {
    return userIdiomService.list();
  }

  @PostMapping("/mine")
  public ResponseEntity<?> add(@RequestBody UserIdiomRequest request) {
    try {
      return ResponseEntity.ok(userIdiomService.add(request));
    } catch (IllegalArgumentException e) {
      return ResponseEntity.badRequest().body(Map.of("error", e.getMessage()));
    }
  }

  @DeleteMapping("/mine/{id}")
  public ResponseEntity<?> delete(@PathVariable String id) {
    if (!userIdiomService.delete(id)) {
      return ResponseEntity.status(404).body(Map.of("error", "追加したイディオムが見つかりません。"));
    }
    return ResponseEntity.noContent().build();
  }

  /** 直近の解答(新しい順。メニューの「最近の解答」)。学習ログから引くので、新しいテーブルは持たない */
  @GetMapping("/history")
  public List<IdiomHistoryItem> history() {
    return historyService.recent();
  }

  /** 色と復習の状態(行があるイディオムだけ) */
  @GetMapping("/progress")
  public ResponseEntity<?> progress() {
    return ResponseEntity.ok(progressService.list());
  }

  @PutMapping("/{id}/color")
  public ResponseEntity<?> setColor(@PathVariable String id, @RequestBody IdiomColorRequest request) {
    if (userIdiomService.findById(id).isEmpty()) {
      return ResponseEntity.status(404).body(Map.of("error", "イディオムが見つかりません。"));
    }
    try {
      return ResponseEntity.ok(progressService.setColor(id, request.color()));
    } catch (IllegalArgumentException e) {
      return ResponseEntity.badRequest().body(Map.of("error", e.getMessage()));
    }
  }
}
