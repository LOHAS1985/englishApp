package com.example.backend.wordbook;

import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * この実行の中で保存・削除した語の控え。WordbookService の一覧のキャッシュは、ここに載った語だけを DB から読み直す
 * (全語を読み直すと1回で数 MB になり、外部 DB の無料枠の転送量を使い切るため)。
 * 確定前の内容を読まないように、トランザクションの中の変更は確定した後に載せる
 */
final class WordbookChanges {

  private static long seq;
  /** 語の ID → 最後に変えたときの番号 */
  private static final Map<Long, Long> LAST_CHANGED = new HashMap<>();

  private WordbookChanges() {
  }

  static synchronized long seq() {
    return seq;
  }

  /** since の番号より後に変えた語の ID */
  static synchronized List<Long> changedAfter(long since) {
    return LAST_CHANGED.entrySet().stream().filter(e -> e.getValue() > since).map(Map.Entry::getKey).toList();
  }

  static void record(Long id) {
    if (!TransactionSynchronizationManager.isSynchronizationActive()) {
      add(id);
      return;
    }
    TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
      @Override
      public void afterCommit() {
        add(id);
      }
    });
  }

  private static synchronized void add(Long id) {
    LAST_CHANGED.put(id, ++seq);
  }
}
