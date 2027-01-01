package com.example.backend.idiom;

import com.example.backend.idiom.dto.IdiomCandidateRequest;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Map;

/**
 * イディオムの追加候補。/export は夜間に GitHub Actions が読むので、端末の鍵ではなく、アクセス履歴の週次レポートと同じ
 * ACCESS_LOG_KEY で守る(返すのは確認待ちの英語の語句だけ。キーが未設定なら常に拒否する)
 */
@RestController
@RequestMapping("/api/idiom-candidates")
public class IdiomCandidateController {

  private final IdiomCandidateService service;
  private final String accessKey;

  public IdiomCandidateController(IdiomCandidateService service, @Value("${access-log.key:}") String accessKey) {
    this.service = service;
    this.accessKey = accessKey;
  }

  @GetMapping
  public ResponseEntity<?> list() {
    return ResponseEntity.ok(service.list());
  }

  @PostMapping
  public ResponseEntity<?> add(@RequestBody IdiomCandidateRequest request) {
    try {
      return ResponseEntity.ok(service.add(request.phrase()));
    } catch (IllegalArgumentException e) {
      return ResponseEntity.badRequest().body(Map.of("error", e.getMessage()));
    }
  }

  @DeleteMapping("/{id}")
  public ResponseEntity<?> delete(@PathVariable Long id) {
    if (!service.delete(id)) {
      return ResponseEntity.status(404).body(Map.of("error", "候補が見つかりません。"));
    }
    return ResponseEntity.noContent().build();
  }

  @GetMapping("/export")
  public ResponseEntity<?> export(@RequestHeader(value = "X-Access-Log-Key", required = false) String key) {
    if (accessKey.isBlank() || key == null
        || !MessageDigest.isEqual(accessKey.getBytes(StandardCharsets.UTF_8), key.getBytes(StandardCharsets.UTF_8))) {
      return ResponseEntity.status(403).body(Map.of("error", "閲覧キーが違います"));
    }
    return ResponseEntity.ok(service.pendingPhrases());
  }
}
