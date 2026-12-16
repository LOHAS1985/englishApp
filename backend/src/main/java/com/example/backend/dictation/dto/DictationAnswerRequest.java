package com.example.backend.dictation.dto;

import java.time.Instant;

/** ディクテーションの1文の解答。typed は書き取った文、plays は音声を再生した回数 */
public record DictationAnswerRequest(String setId, Integer sentenceIndex, String typed, Integer plays,
    Integer durationSeconds, String clientRequestId, Instant answeredAt) {
}
