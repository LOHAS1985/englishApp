package com.example.backend.shadowing;

import org.springframework.data.jpa.repository.JpaRepository;

public interface ShadowingRecordRepository extends JpaRepository<ShadowingRecord, Long> {
}
