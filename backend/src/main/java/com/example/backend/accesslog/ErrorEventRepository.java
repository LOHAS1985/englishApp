package com.example.backend.accesslog;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;

public interface ErrorEventRepository extends JpaRepository<ErrorEvent, Long> {

  List<ErrorEvent> findByCreatedAtAfterOrderByCreatedAtDesc(LocalDateTime after);

  @Transactional
  long deleteByCreatedAtBefore(LocalDateTime before);
}
