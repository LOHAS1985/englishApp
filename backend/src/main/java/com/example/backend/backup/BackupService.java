package com.example.backend.backup;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

import java.sql.Date;
import java.sql.Timestamp;
import java.time.LocalDateTime;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * 学習記録のバックアップ用に、表を丸ごと読み出す。
 * 表の名前は下の固定の一覧だけを使う(SQL に外から文字列を入れない)。
 * 端末の合言葉のトークン(devices)と IP を含むアクセス履歴(access_logs)は、漏れると困るので含めない。
 */
@Service
public class BackupService {

  static final List<String> TABLES = List.of(
      "users",
      "practice_records",
      "writing_records",
      "grammar_records",
      "mock_exams",
      "review_items",
      "speaking_records",
      "dictation_records",
      "shadowing_records",
      "study_logs",
      "wordbook_words",
      "wordbook_bundled_deleted",
      "story_progress",
      "grammar_book_saved_items",
      "idiom_candidates",
      "app_state");

  private final JdbcTemplate jdbc;

  public BackupService(JdbcTemplate jdbc) {
    this.jdbc = jdbc;
  }

  public Map<String, Object> export(LocalDateTime exportedAt) {
    Map<String, Object> tables = new LinkedHashMap<>();
    for (String table : TABLES) {
      tables.put(table, jdbc.queryForList("SELECT * FROM " + table).stream()
          .map(BackupService::plainRow)
          .toList());
    }
    return Map.of("exportedAt", exportedAt.toString(), "tables", tables);
  }

  /** 日付・時刻は JSON で読みやすい文字列にそろえる(タイムゾーンの変換で時刻がずれないように、ローカル時刻のまま) */
  private static Map<String, Object> plainRow(Map<String, Object> row) {
    Map<String, Object> plain = new LinkedHashMap<>();
    row.forEach((column, value) -> plain.put(column, plainValue(value)));
    return plain;
  }

  private static Object plainValue(Object value) {
    if (value instanceof Timestamp ts) {
      return ts.toLocalDateTime().toString();
    }
    if (value instanceof Date date) {
      return date.toLocalDate().toString();
    }
    return value;
  }
}
