package com.example.backend.minimalpair.dto;

import java.time.Instant;

/** 聞き分けの解答の記録。spoken は読み上げた側、answer は選んだ側(どちらも "a" か "b") */
public record MinimalPairAnswerRequest(String pairId, String spoken, String answer, Integer durationSeconds,
    String clientRequestId, Instant answeredAt) {
}
