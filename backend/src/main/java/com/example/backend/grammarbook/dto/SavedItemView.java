package com.example.backend.grammarbook.dto;

import java.time.LocalDateTime;

public record SavedItemView(String chapterId, String sectionId, String heading, LocalDateTime savedAt) {
}
