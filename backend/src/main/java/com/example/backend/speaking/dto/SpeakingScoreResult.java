package com.example.backend.speaking.dto;

/**
 * 採点結果。4観点を各 0〜4 点(16点満点)で返す。
 * Gemini は total を返さなくてよい(サーバーが4観点の合計で上書きする)。
 *
 * @param betterAnswer 答えを改善した英語の例(話し言葉。模範解答のコピーではなく、利用者の答えを直したもの)
 * @param pronunciation 発音・抑揚・間の目安(0〜4)。合計には入れない(公式の4観点に含まれないため、参考として出す)。音声が無かったときは null
 */
public record SpeakingScoreResult(
    Criterion content,
    Criterion structure,
    Criterion vocabulary,
    Criterion grammar,
    String betterAnswer,
    int total,
    Criterion pronunciation) {

  /** 音声なしの結果(発音の目安は無い) */
  public SpeakingScoreResult(Criterion content, Criterion structure, Criterion vocabulary, Criterion grammar,
      String betterAnswer, int total) {
    this(content, structure, vocabulary, grammar, betterAnswer, total, null);
  }

  public record Criterion(int score, String feedback) {
  }
}
