package com.example.backend.stats;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;

import java.time.LocalDate;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

/** 「今週の学習」で日を選んだときの記録の取得。その日(日本時間)の 0:00 以上・翌日の 0:00 未満だけを新しい順に返す */
@SpringBootTest
class StudyLogDayQueryTests {

  private static final long USER = 987_654L;
  private static final LocalDate DAY = LocalDate.of(2026, 11, 20);

  @Autowired
  private StudyLogRepository repository;
  @Autowired
  private org.springframework.jdbc.core.JdbcTemplate jdbc;

  @Test
  void returnsOnlyThatDayNewestFirst() {
    // 本番の表は study_logs.user_id が users を参照するので、先に利用者を作る
    addUser(USER);
    addUser(USER + 1);
    repository.deleteAll(repository.findByUserIdOrderByIdAsc(USER));
    repository.save(new StudyLog(USER, "vocab", "vocab", "a", 1, 1, 30, DAY.minusDays(1).atTime(23, 59)));
    repository.save(new StudyLog(USER, "listening", "toeic-part2", "b", 4, 5, 120, DAY.atStartOfDay()));
    repository.save(new StudyLog(USER, "reading", "toeic-part7", "c", 2, 3, 300, DAY.atTime(21, 0)));
    repository.save(new StudyLog(USER, "grammar", "toeic-part5", "d", 1, 1, 30, DAY.plusDays(1).atStartOfDay()));
    repository.save(new StudyLog(USER + 1, "vocab", "vocab", "e", 1, 1, 30, DAY.atTime(9, 0)));

    List<StudyLog> day = repository.findByUserIdAndCreatedAtGreaterThanEqualAndCreatedAtLessThanOrderByIdDesc(USER,
        DAY.atStartOfDay(), DAY.plusDays(1).atStartOfDay());

    assertThat(day).extracting(StudyLog::getItemId).containsExactly("c", "b");
    repository.deleteAll(repository.findByUserIdOrderByIdAsc(USER));
    repository.deleteAll(repository.findByUserIdOrderByIdAsc(USER + 1));
  }

  private void addUser(long id) {
    Integer found = jdbc.queryForObject("select count(*) from users where id = ?", Integer.class, id);
    if (found == null || found == 0) {
      jdbc.update("insert into users (id, username, password_hash, created_at, roles) values (?, ?, 'x', current_timestamp, 'USER')",
          id, "test-" + id);
    }
  }
}
