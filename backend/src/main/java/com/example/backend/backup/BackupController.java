package com.example.backend.backup;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.LocalDateTime;
import java.util.Map;

/**
 * 学習記録のバックアップ(週次の GitHub Actions が取得し、暗号化してメール送信する)。
 * 利用者の記録をすべて含むため、環境変数 BACKUP_KEY と同じ値を X-Backup-Key ヘッダーで送ったときだけ返す。
 * キーが未設定なら常に拒否する。
 */
@RestController
@RequestMapping("/api/backup")
public class BackupController {

  private final BackupService backupService;
  private final String backupKey;

  public BackupController(BackupService backupService, @Value("${backup.key:}") String backupKey) {
    this.backupService = backupService;
    this.backupKey = backupKey;
  }

  @GetMapping(produces = MediaType.APPLICATION_JSON_VALUE)
  public ResponseEntity<?> export(@RequestHeader(value = "X-Backup-Key", required = false) String key) {
    if (!authorized(key)) {
      return ResponseEntity.status(403).contentType(MediaType.APPLICATION_JSON).body(Map.of("error",
          backupKey.isBlank() ? "サーバーにバックアップキー(BACKUP_KEY)が設定されていません" : "バックアップキーが違います"));
    }
    // 途中のキャッシュ(Render や中継のプロキシ)に記録の写しを残さない
    return ResponseEntity.ok().cacheControl(CacheControl.noStore())
        .body(backupService.export(LocalDateTime.now()));
  }

  private boolean authorized(String key) {
    if (backupKey.isBlank() || key == null) {
      return false;
    }
    return MessageDigest.isEqual(backupKey.getBytes(StandardCharsets.UTF_8), key.getBytes(StandardCharsets.UTF_8));
  }
}
