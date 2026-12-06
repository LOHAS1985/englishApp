package com.example.backend.wordbook.dto;

import java.util.List;

/** 英単語を見せて、日本語の訳を4つから選ぶ問題 */
/** answer は正解の訳(画面が選んだ瞬間に正誤を出すため。採点と記録はこれまでどおりサーバー) */
/** level は水準(1=600点〜4=930点)。登録した語で水準が無ければ null */
public record ChoiceQuestionView(Long wordId, String word, List<String> choices, Integer level,
    String answer) {
}
