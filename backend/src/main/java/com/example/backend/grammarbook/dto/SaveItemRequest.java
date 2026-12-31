package com.example.backend.grammarbook.dto;

/** saved が true なら保存、false なら外す */
public record SaveItemRequest(String chapterId, String sectionId, String heading, boolean saved) {
}
