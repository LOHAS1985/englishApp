package com.example.backend.idiom.dto;

import java.time.LocalDateTime;

/** イディオムの最近の解答の1件(新しい順) */
public record IdiomHistoryItem(String idiomId, String phrase, boolean correct, LocalDateTime createdAt) {
}
