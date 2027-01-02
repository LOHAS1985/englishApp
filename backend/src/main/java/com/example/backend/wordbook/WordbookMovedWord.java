package com.example.backend.wordbook;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.time.LocalDate;
import java.time.LocalDateTime;

/** 単語帳からイディオムに移した語の控え。単語帳の行は消すので、移す前の内容を残す */
@Entity
@Table(name = "wordbook_moved_words")
public class WordbookMovedWord {

  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;

  @Column(name = "user_id", nullable = false)
  private Long userId;

  @Column(nullable = false, length = 60)
  private String word;

  @Column(name = "idiom_id", nullable = false, length = 20)
  private String idiomId;

  @Column(name = "meaning_ja", columnDefinition = "TEXT")
  private String meaningJa;

  @Column(name = "example_en", columnDefinition = "TEXT")
  private String exampleEn;

  @Column(name = "example_answer", length = 60)
  private String exampleAnswer;

  @Column(name = "example_ja", columnDefinition = "TEXT")
  private String exampleJa;

  @Enumerated(EnumType.STRING)
  @Column(nullable = false, length = 10)
  private WordbookColor color;

  @Column(nullable = false)
  private boolean important;

  @Column(name = "times_asked", nullable = false)
  private int timesAsked;

  @Column(name = "times_correct", nullable = false)
  private int timesCorrect;

  @Column(name = "review_stage")
  private Integer reviewStage;

  @Column(name = "next_due_date")
  private LocalDate nextDueDate;

  @Column(name = "last_asked_at")
  private LocalDateTime lastAskedAt;

  @Column(name = "created_at", nullable = false)
  private LocalDateTime createdAt;

  @Column(name = "moved_at", nullable = false)
  private LocalDateTime movedAt;

  protected WordbookMovedWord() {
  }

  WordbookMovedWord(WordbookWord from, String idiomId, LocalDateTime now) {
    this.userId = from.getUserId();
    this.word = from.getWord();
    this.idiomId = idiomId;
    this.meaningJa = from.getMeaningJa();
    this.exampleEn = from.getExampleEn();
    this.exampleAnswer = from.getExampleAnswer();
    this.exampleJa = from.getExampleJa();
    this.color = from.getColor();
    this.important = from.isImportant();
    this.timesAsked = from.getTimesAsked();
    this.timesCorrect = from.getTimesCorrect();
    this.reviewStage = from.getReviewStage();
    this.nextDueDate = from.getNextDueDate();
    this.lastAskedAt = from.getLastAskedAt();
    this.createdAt = from.getCreatedAt();
    this.movedAt = now;
  }

  public String getWord() { return word; }

  public String getIdiomId() { return idiomId; }
}
