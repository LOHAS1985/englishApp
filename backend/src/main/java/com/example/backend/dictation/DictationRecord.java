package com.example.backend.dictation;

import jakarta.persistence.*;
import java.time.LocalDateTime;

/** ディクテーションの1文の解答。書き取った文を残し、聞き取れなかった語の一覧に使う */
@Entity
@Table(name = "dictation_records")
public class DictationRecord {

  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;

  @Column(name = "user_id", nullable = false)
  private Long userId;

  @Column(name = "set_id", nullable = false, length = 20)
  private String setId;

  @Column(name = "sentence_index", nullable = false)
  private int sentenceIndex;

  @Column(nullable = false, columnDefinition = "TEXT")
  private String expected;

  @Column(nullable = false, columnDefinition = "TEXT")
  private String typed;

  @Column(name = "correct_words", nullable = false)
  private int correctWords;

  @Column(name = "total_words", nullable = false)
  private int totalWords;

  @Column(nullable = false)
  private int plays;

  @Column(name = "created_at", nullable = false)
  private LocalDateTime createdAt = LocalDateTime.now();

  public DictationRecord() {
  }

  public DictationRecord(Long userId, String setId, int sentenceIndex, String expected, String typed,
      int correctWords, int totalWords, int plays, LocalDateTime createdAt) {
    this.userId = userId;
    this.setId = setId;
    this.sentenceIndex = sentenceIndex;
    this.expected = expected;
    this.typed = typed;
    this.correctWords = correctWords;
    this.totalWords = totalWords;
    this.plays = plays;
    if (createdAt != null) {
      this.createdAt = createdAt;
    }
  }

  public Long getId() {
    return id;
  }

  public Long getUserId() {
    return userId;
  }

  public String getSetId() {
    return setId;
  }

  public int getSentenceIndex() {
    return sentenceIndex;
  }

  public String getExpected() {
    return expected;
  }

  public String getTyped() {
    return typed;
  }

  public int getCorrectWords() {
    return correctWords;
  }

  public int getTotalWords() {
    return totalWords;
  }

  public int getPlays() {
    return plays;
  }

  public LocalDateTime getCreatedAt() {
    return createdAt;
  }
}
