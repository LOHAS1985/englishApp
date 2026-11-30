package com.example.backend.mock.dto;

import java.util.List;

/** 模試の解答。区切りごとに、出題された問題と答え(A〜D の記号。未解答は空文字)を送る */
public record MockSubmit(String exam, List<Section> sections) {

  /** exam を送らない(古い画面・TOEIC)ときは toeic */
  public MockSubmit(List<Section> sections) {
    this("toeic", sections);
  }


  /** @param durationSeconds 区切りの開始から終了までの秒数 */
  public record Section(String skill, Integer durationSeconds, List<Answer> items) {
  }

  /** @param feature listening / reading / grammar / vocab / writing。問題集を決めるために使う。writing の answers[0] は答案の文章 */
  public record Answer(String feature, String id, List<String> answers) {
  }
}
