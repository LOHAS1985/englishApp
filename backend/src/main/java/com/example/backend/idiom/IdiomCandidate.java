package com.example.backend.idiom;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.time.LocalDateTime;

/** 利用者が入れたイディオムの追加候補(英語だけ)。確認の結果は {@link IdiomCandidateResults} にある */
@Entity
@Table(name = "idiom_candidates")
public class IdiomCandidate {

  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;

  @Column(name = "user_id", nullable = false)
  private Long userId;

  @Column(nullable = false, length = 100)
  private String phrase;

  @Column(name = "created_at", nullable = false)
  private LocalDateTime createdAt;

  protected IdiomCandidate() {
  }

  public IdiomCandidate(Long userId, String phrase, LocalDateTime now) {
    this.userId = userId;
    this.phrase = phrase;
    this.createdAt = now;
  }

  public Long getId() { return id; }

  public Long getUserId() { return userId; }

  public String getPhrase() { return phrase; }
}
