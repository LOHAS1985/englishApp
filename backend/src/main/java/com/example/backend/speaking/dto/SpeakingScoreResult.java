package com.example.backend.speaking.dto;

/**
 * 採点結果。4観点を各 0〜4 点(16点満点)で返す。
 * Gemini は total を返さなくてよい(サーバーが4観点の合計で上書きする)。
 *
 * @param betterAnswer 答えを改善した英語の例(話し言葉。模範解答のコピーではなく、利用者の答えを直したもの)
 * @param pronunciation 発音・抑揚・間の目安(0〜4)。合計には入れない(公式の4観点に含まれないため、参考として出す)。音声が無かったときは null
 * @param official 英検準1級 二次試験の配点での目安(ナレーション 0〜15点、質疑応答 0〜5点)。AI が返さなかった・古い記録は null
 * @param attitude アティチュード(積極性・明瞭な声・自然な応答)の目安(0〜3点)。AI が返さなかった・古い記録は null
 */
public record SpeakingScoreResult(
    Criterion content,
    Criterion structure,
    Criterion vocabulary,
    Criterion grammar,
    String betterAnswer,
    int total,
    Criterion pronunciation,
    Official official,
    Criterion attitude) {

  /** 音声なしの結果(発音の目安は無い) */
  public SpeakingScoreResult(Criterion content, Criterion structure, Criterion vocabulary, Criterion grammar,
      String betterAnswer, int total) {
    this(content, structure, vocabulary, grammar, betterAnswer, total, null, null, null);
  }

  /** 英検の配点の目安が無い結果(古い形) */
  public SpeakingScoreResult(Criterion content, Criterion structure, Criterion vocabulary, Criterion grammar,
      String betterAnswer, int total, Criterion pronunciation) {
    this(content, structure, vocabulary, grammar, betterAnswer, total, pronunciation, null, null);
  }

  /** 英検の配点での点数。max はサーバーが決める(ナレーション 15、質疑応答 5) */
  public record Official(int score, int max, String feedback) {
  }

  public record Criterion(int score, String feedback) {
  }
}
