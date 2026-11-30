package com.example.backend.story;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.time.LocalDateTime;
import java.util.Arrays;
import java.util.List;
import java.util.TreeSet;
import java.util.stream.Collectors;

/**
 * 物語ごとの読み進み(しおりと、読み終えた話)。端末が3台あるので、ブラウザではなくサーバーに持つ。
 * しおりは「何話の何番目の段落」。話の理解確認を終えると、読了に入れて、しおりを次の話の先頭へ進める
 */
@Entity
@Table(name = "story_progress")
public class StoryProgress {

  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;

  @Column(name = "user_id", nullable = false)
  private Long userId;

  @Column(name = "story_id", nullable = false, length = 20)
  private String storyId;

  @Column(name = "bookmark_part", nullable = false)
  private int bookmarkPart;

  @Column(name = "bookmark_paragraph", nullable = false)
  private int bookmarkParagraph;

  /** 読み終えた話の番号(カンマ区切り。例 "1,2") */
  @Column(name = "completed_parts", nullable = false, length = 200)
  private String completedParts = "";

  @Column(name = "updated_at", nullable = false)
  private LocalDateTime updatedAt;

  protected StoryProgress() {
  }

  public StoryProgress(Long userId, String storyId, LocalDateTime now) {
    this.userId = userId;
    this.storyId = storyId;
    this.bookmarkPart = 1;
    this.bookmarkParagraph = 0;
    this.updatedAt = now;
  }

  public void setBookmark(int part, int paragraph, LocalDateTime now) {
    this.bookmarkPart = part;
    this.bookmarkParagraph = paragraph;
    this.updatedAt = now;
  }

  public void markCompleted(int part, LocalDateTime now) {
    TreeSet<Integer> parts = new TreeSet<>(completedPartList());
    parts.add(part);
    this.completedParts = parts.stream().map(String::valueOf).collect(Collectors.joining(","));
    this.updatedAt = now;
  }

  public List<Integer> completedPartList() {
    return completedParts.isBlank() ? List.of()
        : Arrays.stream(completedParts.split(",")).map(String::trim).filter(s -> !s.isEmpty()).map(Integer::valueOf)
            .toList();
  }

  public Long getId() { return id; }

  public Long getUserId() { return userId; }

  public String getStoryId() { return storyId; }

  public int getBookmarkPart() { return bookmarkPart; }

  public int getBookmarkParagraph() { return bookmarkParagraph; }

  public LocalDateTime getUpdatedAt() { return updatedAt; }
}
