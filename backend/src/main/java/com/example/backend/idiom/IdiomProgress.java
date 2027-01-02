package com.example.backend.idiom;

import com.example.backend.wordbook.WordbookColor;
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

/**
 * イディオム1つごとの色と復習の状態。単語帳の単語(WordbookWord)と同じ規則:
 * 間違えたら赤にして翌日に復習、正解したら復習日が来ていれば間隔を延ばす。色は利用者が付ける(正解しても自動では変えない)。
 * 一度も解いていない・色も付けていないイディオムには行を作らない(無色・未出題として扱う)。
 */
@Entity
@Table(name = "idiom_progress")
public class IdiomProgress {

  /** 復習の間隔(日)。単語帳と同じ */
  static final int[] INTERVAL_DAYS = { 1, 3, 7, 14, 30 };

  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;

  @Column(name = "user_id", nullable = false)
  private Long userId;

  @Column(name = "idiom_id", nullable = false, length = 20)
  private String idiomId;

  @Enumerated(EnumType.STRING)
  @Column(nullable = false, length = 10)
  private WordbookColor color = WordbookColor.NONE;

  /** 利用者が重要語句に指定したもの。色(覚え具合)とは別の印 */
  @Column(nullable = false)
  private boolean important;

  @Column(name = "times_asked", nullable = false)
  private int timesAsked;

  @Column(name = "times_correct", nullable = false)
  private int timesCorrect;

  /** 復習の段階(0〜4)。まだ一度も出していなければ null */
  @Column(name = "review_stage")
  private Integer reviewStage;

  @Column(name = "next_due_date")
  private LocalDate nextDueDate;

  @Column(name = "last_asked_at")
  private LocalDateTime lastAskedAt;

  @Column(name = "updated_at", nullable = false)
  private LocalDateTime updatedAt;

  protected IdiomProgress() {
  }

  public IdiomProgress(Long userId, String idiomId, LocalDateTime now) {
    this.userId = userId;
    this.idiomId = idiomId;
    this.updatedAt = now;
  }

  /** 解答を反映する(規則は WordbookWord.recordAnswer と同じ) */
  public void recordAnswer(boolean correct, LocalDateTime now) {
    LocalDate today = now.toLocalDate();
    timesAsked++;
    lastAskedAt = now;
    updatedAt = now;
    if (!correct) {
      reviewStage = 0;
      nextDueDate = today.plusDays(INTERVAL_DAYS[0]);
      color = WordbookColor.RED;
      return;
    }
    timesCorrect++;
    if (reviewStage == null) {
      reviewStage = 1;
      nextDueDate = today.plusDays(INTERVAL_DAYS[1]);
    } else if (nextDueDate == null || !nextDueDate.isAfter(today)) {
      reviewStage = Math.min(reviewStage + 1, INTERVAL_DAYS.length - 1);
      nextDueDate = today.plusDays(INTERVAL_DAYS[reviewStage]);
    }
  }

  public void setColor(WordbookColor color, LocalDateTime now) {
    this.color = color;
    this.updatedAt = now;
  }

  public void setImportant(boolean important, LocalDateTime now) {
    this.important = important;
    this.updatedAt = now;
  }

  /** 単語帳にあったこの語句の色・重要語句・出題の記録を引き継ぐ。イディオム側に色や出題の記録があれば、そちらを残す */
  public void takeOver(WordbookColor wordColor, boolean wordImportant, int asked, int correct, Integer stage,
      LocalDate due, LocalDateTime lastAsked, LocalDateTime now) {
    if (color == WordbookColor.NONE) {
      color = wordColor;
    }
    important = important || wordImportant;
    if (timesAsked == 0) {
      timesAsked = asked;
      timesCorrect = correct;
      reviewStage = stage;
      nextDueDate = due;
      lastAskedAt = lastAsked;
    }
    updatedAt = now;
  }

  public boolean isImportant() { return important; }

  public String getIdiomId() { return idiomId; }

  public WordbookColor getColor() { return color; }

  public int getTimesAsked() { return timesAsked; }

  public int getTimesCorrect() { return timesCorrect; }

  public Integer getReviewStage() { return reviewStage; }

  public LocalDate getNextDueDate() { return nextDueDate; }

  public LocalDateTime getLastAskedAt() { return lastAskedAt; }
}
