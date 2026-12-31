package com.example.backend.grammarbook;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface SavedItemRepository extends JpaRepository<SavedItem, Long> {

  List<SavedItem> findByUserIdOrderByCreatedAtAscIdAsc(Long userId);

  Optional<SavedItem> findByUserIdAndChapterIdAndSectionIdAndHeading(Long userId, String chapterId, String sectionId,
      String heading);
}
