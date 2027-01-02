package com.example.backend.idiom.dto;

import java.time.LocalDate;
import java.time.LocalDateTime;

/** イディオムの色と復習の状態(行があるイディオムだけ返す。無いものは無色・未出題) */
public record IdiomProgressView(String idiomId, String color, int timesAsked, int timesCorrect, Integer reviewStage,
    LocalDate nextDueDate, LocalDateTime lastAskedAt,
    /** 重要語句に指定したか */
    boolean important) {
}
