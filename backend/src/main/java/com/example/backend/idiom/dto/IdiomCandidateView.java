package com.example.backend.idiom.dto;

/** @param status PENDING(確認待ち) / ADDED(一覧に足した) / REJECTED(見送った) */
public record IdiomCandidateView(Long id, String phrase, String status, String note) {
}
