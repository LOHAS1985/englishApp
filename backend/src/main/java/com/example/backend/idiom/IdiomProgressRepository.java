package com.example.backend.idiom;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface IdiomProgressRepository extends JpaRepository<IdiomProgress, Long> {

  List<IdiomProgress> findByUserId(Long userId);

  Optional<IdiomProgress> findByUserIdAndIdiomId(Long userId, String idiomId);
}
