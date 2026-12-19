package com.example.backend.paraphrase.dto;

import java.time.Instant;

/** 言い換えの解答の記録。answer は選んだ選択肢の記号(A〜D) */
public record ParaphraseAnswerRequest(String questionId, String answer, Integer durationSeconds,
    String clientRequestId, Instant answeredAt) {
}
