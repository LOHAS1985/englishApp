package com.example.backend.shadowing.dto;

/** 一致した語の数と、英文の語の数 */
public record ShadowingAnswerResult(int correctWords, int totalWords) {
}
