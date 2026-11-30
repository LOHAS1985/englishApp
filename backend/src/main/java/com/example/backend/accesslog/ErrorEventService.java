package com.example.backend.accesslog;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.regex.Pattern;

/**
 * サーバー側のエラーを記録し、週次のアクセスレポートに件数を出す(ログを見なくても異常に気づけるように)。
 * 記録に失敗しても、元の処理は止めない(エラーの記録のせいで画面が失敗しないように)。
 */
@Service
public class ErrorEventService {

  private static final Logger logger = LoggerFactory.getLogger(ErrorEventService.class);
  private static final DateTimeFormatter TIME = DateTimeFormatter.ofPattern("MM/dd HH:mm");
  static final int MESSAGE_LIMIT = 300;
  static final int RECENT_IN_REPORT = 5;
  /** 鍵らしい長い英数字は、メッセージに混じっていても残さない */
  private static final Pattern SECRET_LIKE = Pattern.compile("[A-Za-z0-9_\\-]{32,}");

  private final ErrorEventRepository repository;
  private final int retentionDays;
  private volatile LocalDate prunedOn;

  public ErrorEventService(ErrorEventRepository repository,
      @Value("${access-log.retention-days:90}") int retentionDays) {
    this.repository = repository;
    this.retentionDays = retentionDays;
  }

  /** エラーを1件記録する。source は発生元(HTTP・Gemini など)、detail は集計の単位 */
  public void record(String source, String detail, String message) {
    try {
      repository.save(new ErrorEvent(LocalDateTime.now(), truncate(source, 40), truncate(detail, 255),
          sanitize(message)));
      pruneIfDue();
    } catch (RuntimeException e) {
      logger.warn("failed to record an error event: {}", e.getMessage());
    }
  }

  /** 保存期間を過ぎた記録を1日1回消す(記録するときに行う。定期実行を足さないため) */
  private void pruneIfDue() {
    LocalDate today = LocalDate.now();
    if (today.equals(prunedOn)) {
      return;
    }
    prunedOn = today;
    repository.deleteByCreatedAtBefore(today.atStartOfDay().minusDays(retentionDays));
  }

  /** 週次メールのエラーの欄 */
  public String report(int days) {
    List<ErrorEvent> events = repository.findByCreatedAtAfterOrderByCreatedAtDesc(LocalDateTime.now().minusDays(days));
    StringBuilder sb = new StringBuilder();
    sb.append("\n■ サーバーのエラー(直近").append(days).append("日): ").append(events.size()).append(" 件\n");
    if (events.isEmpty()) {
      sb.append("  ありませんでした。\n");
      return sb.toString();
    }
    Map<String, Integer> counts = new LinkedHashMap<>();
    events.stream()
        .map(e -> e.getSource() + " " + e.getDetail())
        .sorted()
        .forEach(key -> counts.merge(key, 1, Integer::sum));
    counts.entrySet().stream()
        .sorted(Map.Entry.<String, Integer>comparingByValue().reversed())
        .forEach(e -> sb.append("  ").append(e.getValue()).append(" 件  ").append(e.getKey()).append("\n"));
    sb.append("  最近のエラー:\n");
    events.stream().limit(RECENT_IN_REPORT).forEach(e -> sb.append("   ").append(e.getCreatedAt().format(TIME))
        .append(" ").append(e.getSource()).append(" ").append(e.getDetail())
        .append(e.getMessage() == null ? "" : " … " + e.getMessage()).append("\n"));
    return sb.toString();
  }

  static String sanitize(String message) {
    if (message == null || message.isBlank()) {
      return null;
    }
    return truncate(SECRET_LIKE.matcher(message.replaceAll("\\s+", " ").trim()).replaceAll("***"), MESSAGE_LIMIT);
  }

  private static String truncate(String value, int max) {
    if (value == null) {
      return "";
    }
    return value.length() <= max ? value : value.substring(0, max);
  }
}
