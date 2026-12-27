package com.example.backend.stats;

import com.example.backend.stats.dto.DifficultyReport;
import com.example.backend.stats.dto.StatsSummary;
import com.example.backend.stats.dto.StudyLogItem;
import com.example.backend.stats.dto.WeaknessItem;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDate;
import java.util.List;

/** 学習ログの集計(マイページ)と、全技能をまとめた最近の履歴 */
@RestController
@RequestMapping("/api/stats")
public class StatsController {

  private final StatsService statsService;
  private final WeaknessService weaknessService;
  private final DifficultyStatsService difficultyStatsService;

  public StatsController(StatsService statsService, WeaknessService weaknessService,
      DifficultyStatsService difficultyStatsService) {
    this.statsService = statsService;
    this.weaknessService = weaknessService;
    this.difficultyStatsService = difficultyStatsService;
  }

  @GetMapping("/summary")
  public StatsSummary summary() {
    return statsService.summary();
  }

  @GetMapping("/history")
  public List<StudyLogItem> history() {
    return statsService.recent();
  }

  /** 1日分の記録(日本時間の日付 yyyy-MM-dd)。ホームの「今週の学習」で、日を選んだときに使う */
  @GetMapping("/day")
  public List<StudyLogItem> day(@RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date) {
    return statsService.day(date);
  }

  /** 文法の分野・語彙の品詞・読解/リスニングの設問タイプ別の成績(全期間) */
  @GetMapping("/weakness")
  public List<WeaknessItem> weakness() {
    return weaknessService.summary();
  }

  /** 難易度レベル別の成績(全期間)。画面と形を合わせて変えるので、古い /difficulty とはパスを分ける */
  @GetMapping("/difficulty-levels")
  public DifficultyReport difficultyLevels() {
    return difficultyStatsService.summary();
  }
}
