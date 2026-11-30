package com.example.backend.mock.dto;

import java.util.List;

/**
 * 模試の結果。点数は参考値(換算は ToeicEstimate)。目標は 930 点(L 475 / R 455)。
 * 英検(exam = eiken)は推定点の換算が無いので、各区切りの estimated は正答率(%)、target は合格の目安(%)、
 * estimatedTotal は両方を合わせた正答率(%)、targetTotal は目安(%)を入れる。
 * Part 1 は画像が無いので出題していない(L は Part 2〜4 の正答率で推定する)。
 */
public record MockResult(
    long id,
    Section listening,
    Section reading,
    int estimatedTotal,
    int targetTotal,
    List<Part> parts,
    String exam,
    List<Writing> writing) {

  /** TOEIC の結果(ライティングなし) */
  public MockResult(long id, Section listening, Section reading, int estimatedTotal, int targetTotal,
      List<Part> parts) {
    this(id, listening, reading, estimatedTotal, targetTotal, parts, "toeic", List.of());
  }

  /**
   * 英検のライティング1題。score は AI の採点(16点満点)。答案が空・AI が採点できなかったときは scored = false
   * (空の答案は 0 点として合計に入れ、採点できなかった題は合計に入れない)
   */
  public record Writing(String type, String title, int score, int max, boolean scored, String note) {
  }

  public record Section(String skill, int correct, int total, int estimated, int target, int seconds) {
  }

  /** 形式ごとの正解数(どの形式で落としたかを見るため) */
  public record Part(String type, int correct, int total) {
  }
}
