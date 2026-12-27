package com.example.backend.grammar;

/**
 * 文法の解答記録のうち、集計・出題に使う2列だけ(問題ID・正誤)。
 * GrammarRecord は問題文・解説・訳を含み1行が重いので、全件を読む集計では、この2列だけを DB から読む
 */
public record GrammarAnswer(String questionId, boolean correct) {
}
