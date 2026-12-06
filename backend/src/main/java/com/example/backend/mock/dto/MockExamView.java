package com.example.backend.mock.dto;

import com.example.backend.common.QuestionSetBank.SetImage;

import java.util.List;

/**
 * 模試の問題一式(解答前の形)。正解・解説・台本は含めない。
 * 区切り(セクション)ごとに制限時間があり、順に解く。
 */
public record MockExamView(String exam, List<Section> sections) {

  /** exam は toeic(既定)か eiken */
  public MockExamView(List<Section> sections) {
    this("toeic", sections);
  }


  /** skill: listening / reading(英検のライティングは reading の区切りに入る)。minutes は本番の制限時間 */
  public record Section(String skill, int minutes, List<Item> items) {
  }

  /**
   * 1つの長文・音声(または Part 5 の1問)。feature は解答を送るときの区分(listening / reading / grammar)。
   * 音声だけの形式(Part 2)は questions の文字を空で返す。
   * 英検の語彙は feature = vocab(Part 5 と同じ1問ずつの形)、ライティングは feature = writing
   * (題は title、要約の記事は passage、指示文とポイントは situation。questions は選択肢の無い1問で、答えは文章)。
   * image は TOEIC Part 1 の写真(それ以外は null)。
   */
  public record Item(String feature, String id, String type, String title, String passage, String situation,
      String graphic, SetImage image, List<Question> questions) {
  }

  /** 設問文と選択肢(A, B, C... の順)。Part 5 は設問文が空 */
  public record Question(String question, List<String> choices) {
  }
}
