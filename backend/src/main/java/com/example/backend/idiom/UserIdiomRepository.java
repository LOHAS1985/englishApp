package com.example.backend.idiom;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface UserIdiomRepository extends JpaRepository<UserIdiom, Long> {

  List<UserIdiom> findByUserIdOrderById(Long userId);

  Optional<UserIdiom> findByIdAndUserId(Long id, Long userId);
}
