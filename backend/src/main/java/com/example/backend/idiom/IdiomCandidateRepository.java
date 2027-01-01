package com.example.backend.idiom;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface IdiomCandidateRepository extends JpaRepository<IdiomCandidate, Long> {

  List<IdiomCandidate> findByUserIdOrderByIdDesc(Long userId);
}
