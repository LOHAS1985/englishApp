package com.example.backend.idiom.dto;

import java.time.Instant;

/** イディオム4択(日本語訳を選ぶ)の解答の記録。answer は選んだ訳を持つイディオムの ID */
public record IdiomChoiceAnswerRequest(String idiomId, String answer, Integer durationSeconds,
    String clientRequestId, Instant answeredAt) {
}
