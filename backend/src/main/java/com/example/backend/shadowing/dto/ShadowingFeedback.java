package com.example.backend.shadowing.dto;

import java.util.List;

/**
 * 録音を聞いた AI のフィードバック(参考値)。
 * score は 0〜4(4 = 原音に近く自然)、unclearWords は聞き取りにくかった・抜けた語(英文にある語だけ)、
 * feedback は日本語のコメント、tip は次に試す具体的な練習。
 */
public record ShadowingFeedback(int score, List<String> unclearWords, String feedback, String tip) {
}
