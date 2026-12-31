package com.example.backend.grammarbook;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;

import java.time.LocalDateTime;

/** 文法の教科書で保存した項目1つ。項目には ID が無いので、章・節の ID と見出しで指す */
@Entity
@Table(name = "grammar_book_saved_items",
    uniqueConstraints = @UniqueConstraint(columnNames = { "user_id", "chapter_id", "section_id", "heading" }))
public class SavedItem {

  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;

  @Column(name = "user_id", nullable = false)
  private Long userId;

  @Column(name = "chapter_id", nullable = false, length = 40)
  private String chapterId;

  @Column(name = "section_id", nullable = false, length = 60)
  private String sectionId;

  @Column(nullable = false, length = 200)
  private String heading;

  @Column(name = "created_at", nullable = false)
  private LocalDateTime createdAt;

  protected SavedItem() {
  }

  public SavedItem(Long userId, String chapterId, String sectionId, String heading, LocalDateTime createdAt) {
    this.userId = userId;
    this.chapterId = chapterId;
    this.sectionId = sectionId;
    this.heading = heading;
    this.createdAt = createdAt;
  }

  public String getChapterId() { return chapterId; }

  public String getSectionId() { return sectionId; }

  public String getHeading() { return heading; }

  public LocalDateTime getCreatedAt() { return createdAt; }
}
