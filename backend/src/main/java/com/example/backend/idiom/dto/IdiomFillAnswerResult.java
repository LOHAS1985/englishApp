package com.example.backend.idiom.dto;

/** 採点結果。answer は例文に入っている形(活用形)の正解 */
public record IdiomFillAnswerResult(boolean correct, String answer) {
}
