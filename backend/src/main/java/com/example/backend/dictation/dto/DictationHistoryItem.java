package com.example.backend.dictation.dto;

import java.time.LocalDateTime;

/** 最近の解答。画面は expected と typed を比べて、聞き取れなかった語を数える */
public record DictationHistoryItem(String setId, int sentenceIndex, String expected, String typed, int correctWords,
    int totalWords, int plays, LocalDateTime answeredAt) {
}
