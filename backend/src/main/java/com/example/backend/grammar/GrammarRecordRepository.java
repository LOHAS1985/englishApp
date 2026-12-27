package com.example.backend.grammar;

import com.example.backend.common.TableSignature;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import java.util.List;

public interface GrammarRecordRepository extends JpaRepository<GrammarRecord, Long> {
  List<GrammarRecord> findByUserIdOrderByCreatedAtDesc(Long userId);

  /** 履歴の画面用。問題文・解説を含むので、件数を絞って読む */

  List<GrammarRecord> findByUserIdOrderByIdDesc(Long userId);

  /**
   * 全記録の問題ID・正誤だけ(新しい順)。出題・弱点分析・難易度別の成績が全件を読むときに使う。
   * 問題文・選択肢・解説・訳(1行で約0.5KB)は読まないので、外部 DB の転送量が約20分の1になる
   */
  @Query("select new com.example.backend.grammar.GrammarAnswer(r.questionId, r.correct) "
      + "from GrammarRecord r where r.userId = :userId order by r.id desc")
  List<GrammarAnswer> answersNewestFirst(@Param("userId") Long userId);

  /** 記録が増えたかの判定用(弱点分析のキャッシュ) */
  @Query("select count(r) as count, coalesce(max(r.id), 0) as maxId from GrammarRecord r where r.userId = :userId")
  TableSignature signature(@Param("userId") Long userId);
}
