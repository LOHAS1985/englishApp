package com.example.backend.wordbook;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDateTime;
import java.util.List;

public interface WordbookWordRepository extends JpaRepository<WordbookWord, Long> {
  List<WordbookWord> findByUserIdOrderByIdAsc(Long userId);

  /** 手動・読解から登録した語のうち、例文がある語(起動時の例文の修正。全語を読まない) */
  List<WordbookWord> findByUserIdAndBundledIdIsNullAndExampleEnIsNotNullOrderByIdAsc(Long userId);

  /** まだ例文などを補っていない登録した語(WordbookEnrichmentService) */
  List<WordbookWord> findByUserIdAndBundledIdIsNullAndEnrichedAtIsNullOrderByIdAsc(Long userId);

  /** 訳が揃っていない語(WordbookTranslationService) */
  List<WordbookWord> findByUserIdAndTranslationStatusNotOrderByIdAsc(Long userId,
      WordbookWord.TranslationStatus status);

  /** 解放前の語が残っているか(全語を読まずに確かめる。WordbookUnlockService) */
  boolean existsByUserIdAndUnlockedFalse(Long userId);

  List<WordbookWord> findByUserIdAndUnlockedFalseOrderByIdAsc(Long userId);

  /**
   * 語が変わったかの判定用の印(WordbookService の一覧のキャッシュ)。件数・最大 ID で追加と削除を、
   * 最大の更新日時で色・訳・出題の記録の変更を見る
   */
  @Query("select count(w) as count, coalesce(max(w.id), 0) as maxId, max(w.updatedAt) as maxUpdatedAt"
      + " from WordbookWord w where w.userId = :userId")
  Signature signature(@Param("userId") Long userId);

  interface Signature {
    long getCount();

    long getMaxId();

    LocalDateTime getMaxUpdatedAt();
  }
}
