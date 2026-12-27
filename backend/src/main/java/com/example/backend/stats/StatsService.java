package com.example.backend.stats;

import com.example.backend.common.SignatureCache;
import com.example.backend.common.TableSignature;
import com.example.backend.config.CurrentUserProvider;
import com.example.backend.review.ReviewService;
import com.example.backend.review.ReviewService.ReviewSummary;
import com.example.backend.stats.dto.StatsSummary;
import com.example.backend.stats.dto.StatsSummary.DailyStats;
import com.example.backend.stats.dto.StatsSummary.SkillStats;
import com.example.backend.stats.dto.StatsSummary.Totals;
import com.example.backend.stats.dto.StatsSummary.TypeStats;
import com.example.backend.stats.dto.StudyLogItem;
import org.springframework.stereotype.Service;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.function.Predicate;

/** 学習ログを技能別・形式別・日別に集計する */
@Service
public class StatsService {

  /**
   * 4技能+語彙+物語。文法(TOEIC Part 5)はリーディングに含める。
   * 物語(読書。story)は読解に入れず単独で数える(今日のメニューの技能の順位には入れない)
   */
  public static final List<String> SKILLS = List.of("listening", "reading", "writing", "speaking", "vocab", "story");

  static final int DAILY_DAYS = 14;

  private final StudyLogRepository repository;
  private final CurrentUserProvider currentUserProvider;
  private final ReviewService reviewService;
  /**
   * 直近30日の学習ログ。ホーム・マイページが開くたびに呼ぶので、ログが増える(か日付が変わる)までは読み直さない
   * (毎回読むと、外部 DB の転送量を使う)。中のログは読むだけに使い、変えないこと
   */
  private final SignatureCache<List<StudyLog>> logsCache = new SignatureCache<>();

  public StatsService(StudyLogRepository repository, CurrentUserProvider currentUserProvider,
      ReviewService reviewService) {
    this.repository = repository;
    this.currentUserProvider = currentUserProvider;
    this.reviewService = reviewService;
  }

  public static String skillOf(String feature) {
    return "grammar".equals(feature) ? "reading" : feature;
  }

  public StatsSummary summary() {
    LocalDate today = LocalDate.now(StudyLogService.JST);
    Long userId = currentUserProvider.getCurrentUserId();
    // 印を先に読んでから学習ログを読む(読む間にログが増えても、次の呼び出しで印が変わって読み直される)。
    // 直近30日の範囲は日付で変わるので、印に今日の日付も入れる。復習の件数は毎回読む(学習ログとは別の表)
    TableSignature signature = repository.signature(userId);
    List<StudyLog> logs = logsCache.get(List.of(userId, today, signature.getCount(), signature.getMaxId()),
        () -> List.copyOf(repository.findByUserIdAndCreatedAtGreaterThanEqual(userId,
            today.minusDays(29).atStartOfDay())));
    return summarize(logs, today, reviewService.summary());
  }

  static StatsSummary summarize(List<StudyLog> logs, LocalDate today,
      Map<String, ReviewSummary> review) {
    LocalDateTime todayStart = today.atStartOfDay();
    LocalDateTime weekStart = today.minusDays(6).atStartOfDay();

    List<SkillStats> skills = new ArrayList<>();
    for (String skill : SKILLS) {
      Predicate<StudyLog> isSkill = l -> skill.equals(skillOf(l.getFeature()));
      skills.add(new SkillStats(skill,
          totals(logs, isSkill.and(l -> !l.getCreatedAt().isBefore(weekStart))),
          totals(logs, isSkill)));
    }

    Map<String, List<StudyLog>> byType = new LinkedHashMap<>();
    for (StudyLog l : logs) {
      byType.computeIfAbsent(l.getItemType(), k -> new ArrayList<>()).add(l);
    }
    List<TypeStats> types = byType.entrySet().stream()
        .map(e -> new TypeStats(e.getKey(), skillOf(e.getValue().getFirst().getFeature()),
            totals(e.getValue(), l -> !l.getCreatedAt().isBefore(weekStart)), totals(e.getValue(), l -> true)))
        .toList();

    List<DailyStats> daily = new ArrayList<>();
    for (int i = DAILY_DAYS - 1; i >= 0; i--) {
      LocalDate date = today.minusDays(i);
      Map<String, Integer> seconds = new LinkedHashMap<>();
      for (String skill : SKILLS) {
        seconds.put(skill, 0);
      }
      for (StudyLog l : logs) {
        if (l.getCreatedAt().toLocalDate().equals(date)) {
          seconds.merge(skillOf(l.getFeature()), l.getDurationSeconds(), Integer::sum);
        }
      }
      daily.add(new DailyStats(date.toString(), seconds));
    }

    return new StatsSummary(totals(logs, l -> !l.getCreatedAt().isBefore(todayStart)), skills, types, daily, review);
  }

  static Totals totals(List<StudyLog> logs, Predicate<StudyLog> filter) {
    int sessions = 0;
    int seconds = 0;
    int correct = 0;
    int total = 0;
    for (StudyLog l : logs) {
      if (!filter.test(l)) {
        continue;
      }
      sessions++;
      seconds += l.getDurationSeconds();
      // ライティングの得点は正答率に混ぜない(16点満点の得点で別に見る)
      if (l.getCorrectCount() != null && l.getTotalCount() != null && !"writing".equals(l.getFeature())) {
        correct += l.getCorrectCount();
        total += l.getTotalCount();
      }
    }
    return new Totals(sessions, seconds, correct, total);
  }

  /** その日(日本時間)の記録を新しい順に。ホームの「今週の学習」で、日を選んだときに出す */
  public List<StudyLogItem> day(LocalDate date) {
    return repository.findByUserIdAndCreatedAtGreaterThanEqualAndCreatedAtLessThanOrderByIdDesc(
        currentUserProvider.getCurrentUserId(), date.atStartOfDay(), date.plusDays(1).atStartOfDay()).stream()
        .map(StudyLogItem::from)
        .toList();
  }

  public List<StudyLogItem> recent() {
    return repository.findTop50ByUserIdOrderByIdDesc(currentUserProvider.getCurrentUserId()).stream()
        .map(StudyLogItem::from)
        .toList();
  }
}
