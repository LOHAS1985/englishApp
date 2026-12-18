package com.example.backend.shadowing;

import jakarta.persistence.*;
import java.time.LocalDateTime;

/** シャドーイングの1文の記録。音声認識で得た文字起こし(spoken)と、英文との語の一致を残す(録音は保存しない) */
@Entity
@Table(name = "shadowing_records")
public class ShadowingRecord {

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
  private String spoken;

  @Column(name = "correct_words", nullable = false)
  private int correctWords;

  @Column(name = "total_words", nullable = false)
  private int totalWords;

  @Column(nullable = false)
  private int plays;

  @Column(name = "created_at", nullable = false)
  private LocalDateTime createdAt = LocalDateTime.now();

  public ShadowingRecord() {
  }

  public ShadowingRecord(Long userId, String setId, int sentenceIndex, String expected, String spoken,
      int correctWords, int totalWords, int plays, LocalDateTime createdAt) {
    this.userId = userId;
    this.setId = setId;
    this.sentenceIndex = sentenceIndex;
    this.expected = expected;
    this.spoken = spoken;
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

  public String getSpoken() {
    return spoken;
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
