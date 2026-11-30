package com.example.backend.story;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface StoryProgressRepository extends JpaRepository<StoryProgress, Long> {

  List<StoryProgress> findByUserId(Long userId);

  Optional<StoryProgress> findByUserIdAndStoryId(Long userId, String storyId);
}
