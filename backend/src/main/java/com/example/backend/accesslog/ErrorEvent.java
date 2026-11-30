package com.example.backend.accesslog;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.time.LocalDateTime;

/** サーバー側のエラー1件(API の 5xx 応答、外部 API の失敗)。IP や利用者の入力は持たない */
@Entity
@Table(name = "error_events")
public class ErrorEvent {

  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;

  @Column(name = "created_at", nullable = false)
  private LocalDateTime createdAt;

  /** 発生元(HTTP・Gemini・DeepL など) */
  @Column(nullable = false, length = 40)
  private String source;

  /** 集計の単位(例: 「POST /api/writing/score 502」) */
  @Column(nullable = false, length = 255)
  private String detail;

  /** 例外のメッセージなど(短く切る) */
  @Column(length = 300)
  private String message;

  protected ErrorEvent() {
  }

  public ErrorEvent(LocalDateTime createdAt, String source, String detail, String message) {
    this.createdAt = createdAt;
    this.source = source;
    this.detail = detail;
    this.message = message;
  }

  public Long getId() { return id; }

  public LocalDateTime getCreatedAt() { return createdAt; }

  public String getSource() { return source; }

  public String getDetail() { return detail; }

  public String getMessage() { return message; }
}
