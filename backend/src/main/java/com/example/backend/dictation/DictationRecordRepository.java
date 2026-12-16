package com.example.backend.dictation;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface DictationRecordRepository extends JpaRepository<DictationRecord, Long> {

  List<DictationRecord> findTop100ByUserIdOrderByCreatedAtDescIdDesc(Long userId);
}
