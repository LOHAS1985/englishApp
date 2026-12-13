package com.example.backend.dictation.dto;

/** 採点の結果。一致した語の数と、英文の語の数 */
public record DictationAnswerResult(int correctWords, int totalWords) {
}
