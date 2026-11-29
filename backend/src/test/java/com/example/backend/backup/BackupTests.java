package com.example.backend.backup;

import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.Timestamp;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.stream.Stream;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

/** 学習記録のバックアップ(表の一覧・日時の書式・キーの照合) */
class BackupTests {

  private final JdbcTemplate jdbc = mock(JdbcTemplate.class);

  @Test
  void exportsOnlyTheLearningTablesAndKeepsTimesReadable() {
    when(jdbc.queryForList(anyString())).thenReturn(List.of(Map.of(
        "id", 1L,
        "created_at", Timestamp.valueOf("2026-11-28 21:15:00"))));
    BackupService service = new BackupService(jdbc);

    Map<String, Object> body = service.export(LocalDateTime.of(2026, 11, 29, 6, 0));
    @SuppressWarnings("unchecked")
    Map<String, Object> tables = (Map<String, Object>) body.get("tables");

    assertThat(body.get("exportedAt")).isEqualTo("2026-11-29T06:00");
    // 端末の合言葉のトークンと IP の表は含めない
    assertThat(tables.keySet()).doesNotContain("devices", "access_logs");
    assertThat(tables.keySet()).containsExactlyElementsOf(BackupService.TABLES);
    List<?> rows = (List<?>) tables.get("practice_records");
    assertThat(((Map<?, ?>) rows.get(0)).get("created_at")).isEqualTo("2026-11-28T21:15");
  }

  @Test
  void everyExportedTableExistsInTheMigrations() throws IOException {
    // 表の名前の打ち間違いは、実行するまで分からないので、マイグレーションの CREATE TABLE と突き合わせる
    String migrations;
    try (Stream<Path> files = Files.list(Path.of("src/main/resources/db/migration"))) {
      migrations = files.map(p -> {
        try {
          return Files.readString(p);
        } catch (IOException e) {
          throw new IllegalStateException(e);
        }
      }).reduce("", (a, b) -> a + "\n" + b).toLowerCase();
    }
    for (String table : BackupService.TABLES) {
      assertThat(migrations).as("表 %s がマイグレーションにない", table)
          .containsPattern("create table (if not exists )?" + table + "\\b");
    }
  }

  @Test
  void refusesWhenTheKeyIsNotConfiguredOrDoesNotMatch() {
    BackupService service = mock(BackupService.class);

    assertThat(new BackupController(service, "").export("anything").getStatusCode())
        .isEqualTo(HttpStatus.FORBIDDEN);
    assertThat(new BackupController(service, "secret-key").export(null).getStatusCode())
        .isEqualTo(HttpStatus.FORBIDDEN);
    assertThat(new BackupController(service, "secret-key").export("wrong-key").getStatusCode())
        .isEqualTo(HttpStatus.FORBIDDEN);
  }

  @Test
  void returnsTheBackupWithNoStoreWhenTheKeyMatches() {
    BackupService service = mock(BackupService.class);
    when(service.export(org.mockito.ArgumentMatchers.any())).thenReturn(Map.of("tables", Map.of()));

    ResponseEntity<?> res = new BackupController(service, "secret-key").export("secret-key");

    assertThat(res.getStatusCode()).isEqualTo(HttpStatus.OK);
    assertThat(res.getHeaders().getCacheControl()).contains("no-store");
  }
}
