package com.example.backend.stats.dto;

import java.util.List;

/** 形式ごとの、難易度レベル別の成績。levels はレベル1〜5の順に必ず5件 */
public record DifficultyItem(String feature, String type, List<Level> levels) {

  /**
   * available は問題集にあるそのレベルの設問数、answered と correct は解いた設問数と正解数
   * (設問ごと。セット問題は設問単位で数える)。
   */
  public record Level(int level, int available, int answered, int correct) {
  }
}
