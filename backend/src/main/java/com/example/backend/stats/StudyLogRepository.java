package com.example.backend.stats;

import com.example.backend.common.TableSignature;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDateTime;
import java.util.Collection;
import java.util.List;

public interface StudyLogRepository extends JpaRepository<StudyLog, Long> {
  List<StudyLog> findByUserIdAndCreatedAtGreaterThanEqual(Long userId, LocalDateTime from);

  /** 解答の再送で、すでに保存した解答かの判定用 */
  boolean existsByUserIdAndClientRequestId(Long userId, String clientRequestId);

  List<StudyLog> findTop50ByUserIdOrderByIdDesc(Long userId);

  /** 1日分の記録(新しい順)。from 以上・to 未満 */
  List<StudyLog> findByUserIdAndCreatedAtGreaterThanEqualAndCreatedAtLessThanOrderByIdDesc(Long userId,
      LocalDateTime from, LocalDateTime to);

  /** 直近の解答(新しい順)。形式(item_type)で絞る。イディオムの「最近の解答」用 */
  List<StudyLog> findTop10ByUserIdAndItemTypeInOrderByIdDesc(Long userId, Collection<String> itemTypes);

  /** 補助ドリル(言い換え・聞き分け)の出し直し用。形式の全期間を新しい順に */
  List<StudyLog> findByUserIdAndItemTypeOrderByIdDesc(Long userId, String itemType);

  /** レベル(経験値)の計算用。全期間を古い順に */
  List<StudyLog> findByUserIdOrderByIdAsc(Long userId);

  /** 記録が増えたかの判定用(レベルのキャッシュ) */
  @Query("select count(l) as count, coalesce(max(l.id), 0) as maxId from StudyLog l where l.userId = :userId")
  TableSignature signature(@Param("userId") Long userId);
}
