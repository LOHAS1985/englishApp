package com.example.backend.shadowing;

import com.example.backend.shadowing.dto.ShadowingAnswerRequest;
import com.example.backend.shadowing.dto.ShadowingFeedback;
import com.example.backend.shadowing.dto.ShadowingFeedbackRequest;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

/** シャドーイング。出題は画面が同梱のデータ(ディクテーションと同じ)で行い、ここは練習の記録と、録音への AI のフィードバックを受け持つ */
@RestController
@RequestMapping("/api/shadowing")
public class ShadowingController {

  private final ShadowingService service;

  public ShadowingController(ShadowingService service) {
    this.service = service;
  }

  /** 画面の送信待ちの列が送る。対象が見つからないときは 404(列が、問題集の更新の反映を待って再送する) */
  @PostMapping("/answer")
  public ResponseEntity<?> answer(@RequestBody ShadowingAnswerRequest request) {
    try {
      return ResponseEntity.ok(service.answer(request));
    } catch (IllegalArgumentException e) {
      return ResponseEntity.status(404).body(Map.of("error", e.getMessage()));
    }
  }

  /** 録音を AI に聞かせる。無料枠を使うので、利用者が押したときだけ呼ぶ */
  @PostMapping("/feedback")
  public ShadowingFeedback feedback(@RequestBody ShadowingFeedbackRequest request) {
    return service.feedback(request);
  }
}
