package com.example.backend.stats;

import com.example.backend.common.PracticeRecord;
import com.example.backend.common.PracticeRecordRepository;
import com.example.backend.common.QuestionSetBank;
import com.example.backend.common.SignatureCache;
import com.example.backend.common.QuestionSetBank.QuestionSet;
import com.example.backend.common.TableSignature;
import com.example.backend.common.Difficulty;
import com.example.backend.config.CurrentUserProvider;
import com.example.backend.grammar.GrammarQuestionBank;
import com.example.backend.grammar.GrammarRecordRepository;
import com.example.backend.listening.ListeningQuestionBank;
import com.example.backend.reading.ReadingQuestionBank;
import com.example.backend.stats.dto.DifficultyItem;
import com.example.backend.stats.dto.DifficultyReport;
import com.example.backend.vocab.VocabQuestionBank;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * 難易度レベル(1〜5)別の成績。形式ごとに、問題集の設問数・解いた設問数・正解数を数える。
 * レベルは、セット問題では設問ごとの難易度(docs/difficulty-criteria.md の 6)、無ければセットの難易度。
 * 記録には解いた時点のレベルを持たないので、今の問題集の値で数える。
 */
@Service
public class DifficultyStatsService {

  /** 成績を見る機能(文法は別の記録表) */
  private static final List<String> PRACTICE_FEATURES = List.of("vocab", "reading", "listening");

  private final GrammarRecordRepository grammarRecordRepository;
  private final PracticeRecordRepository practiceRecordRepository;
  private final GrammarQuestionBank grammarBank;
  private final VocabQuestionBank vocabBank;
  private final ReadingQuestionBank readingBank;
  private final ListeningQuestionBank listeningBank;
  private final CurrentUserProvider currentUserProvider;
  /** 記録が増えるまでは使い回す(弱点分析と同じ方式) */
  private final SignatureCache<DifficultyReport> cache = new SignatureCache<>();

  public DifficultyStatsService(GrammarRecordRepository grammarRecordRepository,
      PracticeRecordRepository practiceRecordRepository, GrammarQuestionBank grammarBank,
      VocabQuestionBank vocabBank, ReadingQuestionBank readingBank, ListeningQuestionBank listeningBank,
      CurrentUserProvider currentUserProvider) {
    this.grammarRecordRepository = grammarRecordRepository;
    this.practiceRecordRepository = practiceRecordRepository;
    this.grammarBank = grammarBank;
    this.vocabBank = vocabBank;
    this.readingBank = readingBank;
    this.listeningBank = listeningBank;
    this.currentUserProvider = currentUserProvider;
  }

  public DifficultyReport summary() {
    Long userId = currentUserProvider.getCurrentUserId();
    TableSignature grammar = grammarRecordRepository.signature(userId);
    TableSignature practice = practiceRecordRepository.signature(userId, PRACTICE_FEATURES);
    return cache.get(List.of(userId, grammar.getCount(), grammar.getMaxId(), practice.getCount(),
        practice.getMaxId()), () -> compute(userId));
  }

  private DifficultyReport compute(Long userId) {
    List<DifficultyItem> items = new ArrayList<>();
    int uncounted = 0;

    Tally grammar = new Tally();
    grammarBank.all().forEach(q -> grammar.question("toeic-part5", grammarBank.difficulty(q.id())));
    for (var r : grammarRecordRepository.findByUserIdOrderByIdDesc(userId)) {
      if (r.getQuestionId() != null && grammarBank.findById(r.getQuestionId()).isPresent()) {
        grammar.answer("toeic-part5", grammarBank.difficulty(r.getQuestionId()), r.isCorrect());
      } else {
        uncounted++;
      }
    }
    items.addAll(grammar.items("grammar"));

    Tally vocab = new Tally();
    vocabBank.all().forEach(q -> vocab.question("vocab", vocabBank.difficulty(q.id())));
    for (PracticeRecord r : answered(userId, "vocab")) {
      if (vocabBank.findById(r.getItemId()).isPresent()) {
        vocab.answer("vocab", vocabBank.difficulty(r.getItemId()), r.getCorrect());
      } else {
        uncounted++;
      }
    }
    items.addAll(vocab.items("vocab"));

    uncounted += sets(items, "reading", readingBank, answered(userId, "reading"));
    uncounted += sets(items, "listening", listeningBank, answered(userId, "listening"));
    return new DifficultyReport(items, uncounted);
  }

  private List<PracticeRecord> answered(Long userId, String feature) {
    return practiceRecordRepository.findByUserIdAndFeatureOrderByIdDesc(userId, feature).stream()
        .filter(r -> r.getCorrect() != null)
        .toList();
  }

  /** @return 数えられなかった解答の数 */
  private static int sets(List<DifficultyItem> items, String feature, QuestionSetBank bank,
      List<PracticeRecord> answers) {
    Tally tally = new Tally();
    for (QuestionSet set : bank.all()) {
      for (int i = 0; i < set.questions().size(); i++) {
        tally.question(set.type(), level(bank, set, i));
      }
    }
    int uncounted = 0;
    for (PracticeRecord r : answers) {
      QuestionSet set = bank.findById(r.getItemId()).orElse(null);
      int index = r.getQuestionNo() - 1;
      if (set == null || index < 0 || index >= set.questions().size()) {
        uncounted++;
      } else {
        tally.answer(set.type(), level(bank, set, index), r.getCorrect());
      }
    }
    items.addAll(tally.items(feature));
    return uncounted;
  }

  private static int level(QuestionSetBank bank, QuestionSet set, int index) {
    Integer own = set.questions().get(index).difficulty();
    return own == null ? bank.difficulty(set.id()) : Math.max(Difficulty.EASY, Math.min(Difficulty.MAX_LEVEL, own));
  }

  /** 形式ごと・レベルごとの数え上げ。counts の添字は [レベル-1][設問数, 解いた数, 正解数] */
  private static final class Tally {
    private final Map<String, int[][]> byType = new LinkedHashMap<>();

    private int[] counts(String type, int level) {
      return byType.computeIfAbsent(type, k -> new int[Difficulty.MAX_LEVEL][3])[level - 1];
    }

    void question(String type, int level) {
      counts(type, level)[0]++;
    }

    void answer(String type, int level, boolean correct) {
      int[] c = counts(type, level);
      c[1]++;
      if (correct) c[2]++;
    }

    List<DifficultyItem> items(String feature) {
      return byType.entrySet().stream().sorted(Map.Entry.comparingByKey()).map(e -> {
        List<DifficultyItem.Level> levels = new ArrayList<>();
        for (int i = 0; i < e.getValue().length; i++) {
          int[] c = e.getValue()[i];
          levels.add(new DifficultyItem.Level(i + 1, c[0], c[1], c[2]));
        }
        return new DifficultyItem(feature, e.getKey(), levels);
      }).toList();
    }
  }
}
