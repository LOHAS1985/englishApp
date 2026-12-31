package com.example.backend.grammarbook;

import com.example.backend.config.CurrentUserProvider;
import com.example.backend.grammarbook.dto.SaveItemRequest;
import com.example.backend.grammarbook.dto.SavedItemView;
import com.example.backend.stats.StudyLogService;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;

/** 文法の教科書で保存した項目の読み書き。本文は画面に同梱しているので、ここは指し先だけを持つ */
@Service
public class GrammarBookService {

  private final SavedItemRepository repository;
  private final CurrentUserProvider currentUserProvider;

  public GrammarBookService(SavedItemRepository repository, CurrentUserProvider currentUserProvider) {
    this.repository = repository;
    this.currentUserProvider = currentUserProvider;
  }

  @Transactional(readOnly = true)
  public List<SavedItemView> list() {
    return repository.findByUserIdOrderByCreatedAtAscIdAsc(currentUserProvider.getCurrentUserId()).stream()
        .map(s -> new SavedItemView(s.getChapterId(), s.getSectionId(), s.getHeading(), s.getCreatedAt()))
        .toList();
  }

  /** 保存する・外す。画面は送れなかった分を送り直すので、同じ内容を何度受けても結果が変わらないようにする */
  @Transactional
  public void set(SaveItemRequest request) {
    String chapterId = required(request.chapterId(), 40);
    String sectionId = required(request.sectionId(), 60);
    String heading = required(request.heading(), 200);
    Long userId = currentUserProvider.getCurrentUserId();
    var existing = repository.findByUserIdAndChapterIdAndSectionIdAndHeading(userId, chapterId, sectionId, heading);
    if (!request.saved()) {
      existing.ifPresent(repository::delete);
    } else if (existing.isEmpty()) {
      repository.save(new SavedItem(userId, chapterId, sectionId, heading, LocalDateTime.now(StudyLogService.JST)));
    }
  }

  private static String required(String value, int maxLength) {
    if (value == null || value.isBlank() || value.length() > maxLength) {
      throw new IllegalArgumentException("保存する項目の指定が正しくありません");
    }
    return value;
  }
}
