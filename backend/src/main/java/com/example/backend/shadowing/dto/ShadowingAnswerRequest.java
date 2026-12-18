package com.example.backend.shadowing.dto;

import java.time.Instant;

/** シャドーイングの1文の記録。spoken は音声認識で得た文字起こし、plays は音声を再生した回数 */
public record ShadowingAnswerRequest(String setId, Integer sentenceIndex, String spoken, Integer plays,
    Integer durationSeconds, String clientRequestId, Instant answeredAt) {
}
