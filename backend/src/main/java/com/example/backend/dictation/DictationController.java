package com.example.backend.dictation;

import com.example.backend.dictation.dto.DictationAnswerRequest;
import com.example.backend.dictation.dto.DictationHistoryItem;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

/** ディクテーション。出題・採点は画面が同梱のデータで行い、ここは解答の記録と履歴だけを受け持つ */
@RestController
@RequestMapping("/api/dictation")
public class DictationController {

  private final DictationService service;

  public DictationController(DictationService service) {
    this.service = service;
  }

  @PostMapping("/answer")
  public ResponseEntity<?> answer(@RequestBody DictationAnswerRequest request) {
    try {
      return ResponseEntity.ok(service.answer(request));
    } catch (IllegalArgumentException e) {
      return ResponseEntity.status(404).body(Map.of("error", e.getMessage()));
    }
  }

  @GetMapping("/history")
  public List<DictationHistoryItem> history() {
    return service.history();
  }
}
