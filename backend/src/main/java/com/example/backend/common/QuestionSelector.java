package com.example.backend.common;

import com.example.backend.common.QuestionPicker.Attempt;
import com.example.backend.config.CurrentUserProvider;
import com.example.backend.grammar.GrammarRecordRepository;
import com.example.backend.stats.StudyLog;
import com.example.backend.stats.StudyLogRepository;
import com.example.backend.writing.WritingRecordRepository;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ThreadLocalRandom;

/** 各機能の解答記録を読み、{@link QuestionPicker} で次に出す問題を選ぶ */
@Service
public class QuestionSelector {

  /** ライティングはこの点数(16点満点)未満を「復習が必要」とみなす */
  static final int WRITING_PASS_SCORE = 10;

  private final PracticeRecordRepository practiceRecordRepository;
  private final GrammarRecordRepository grammarRecordRepository;
  private final WritingRecordRepository writingRecordRepository;
  private final StudyLogRepository studyLogRepository;
  private final CurrentUserProvider currentUserProvider;

  public QuestionSelector(PracticeRecordRepository practiceRecordRepository,
      GrammarRecordRepository grammarRecordRepository,
      WritingRecordRepository writingRecordRepository,
      StudyLogRepository studyLogRepository,
      CurrentUserProvider currentUserProvider) {
    this.practiceRecordRepository = practiceRecordRepository;
    this.grammarRecordRepository = grammarRecordRepository;
    this.writingRecordRepository = writingRecordRepository;
    this.studyLogRepository = studyLogRepository;
    this.currentUserProvider = currentUserProvider;
  }

  /**
   * @param feature    grammar / vocab / reading / listening / writing / speaking
   * @param candidates 出題候補の ID
   * @param exclude    画面に表示中の問題の ID(続けて出さない)。null 可
   */
  public String pick(String feature, List<String> candidates, String exclude) {
    return QuestionPicker.pick(candidates, history(feature), exclude, ThreadLocalRandom.current());
  }

  /** 画面側で出題するための解答履歴1行(設問ごと。新しい順) */
  public record AnswerRow(String itemId, int questionNo, Boolean correct) {
  }

  /** 画面側で出題を選ぶ機能(問題集を画面に同梱しているもの) */
  static final Set<String> CLIENT_PICK_FEATURES = Set.of("grammar", "vocab", "reading", "listening");

  /** 解答を学習ログにだけ残す補助ドリル(画面の呼び名 → 学習ログの item_type) */
  private static final Map<String, String> DRILL_ITEM_TYPES = Map.of("paraphrase", "paraphrase", "minimal-pairs",
      "minimal-pair", "dictation", "dictation", "shadowing", "shadowing");

  /**
   * 画面側の出題(QuestionPicker の移植)に使う解答履歴。画面はこれをブラウザに保存しておき、
   * サーバーの起動を待たずに次の問題を選ぶ。
   */
  public List<AnswerRow> answerRows(String feature) {
    String itemType = DRILL_ITEM_TYPES.get(feature);
    if (itemType != null) {
      return drillRows(feature, studyLogRepository
          .findByUserIdAndItemTypeOrderByIdDesc(currentUserProvider.getCurrentUserId(), itemType));
    }
    if (!CLIENT_PICK_FEATURES.contains(feature)) {
      throw new IllegalArgumentException("この機能の履歴は取得できません: " + feature);
    }
    Long userId = currentUserProvider.getCurrentUserId();
    if ("grammar".equals(feature)) {
      return grammarRecordRepository.answersNewestFirst(userId).stream()
          .filter(r -> r.questionId() != null)
          .map(r -> new AnswerRow(r.questionId(), 1, r.correct()))
          .toList();
    }
    return practiceRecordRepository.findByUserIdAndFeatureOrderByIdDesc(userId, feature).stream()
        .map(r -> new AnswerRow(r.getItemId(), r.getQuestionNo(), r.getCorrect()))
        .toList();
  }

  /**
   * 聞き分けの項目は「ペア:読み上げた側」で記録しているので、ペアの ID にする。
   * ディクテーション・シャドーイングの「セット:文の番号」はそのまま返し、画面がセットごとにまとめる
   */
  static List<AnswerRow> drillRows(String feature, List<StudyLog> logsNewestFirst) {
    return logsNewestFirst.stream()
        .filter(l -> l.getItemId() != null && l.getCorrectCount() != null)
        .map(l -> new AnswerRow("minimal-pairs".equals(feature) ? l.getItemId().split(":", 2)[0] : l.getItemId(), 1,
            l.getCorrectCount() > 0))
        .toList();
  }

  /** 解答履歴(新しい順) */
  private List<Attempt> history(String feature) {
    Long userId = currentUserProvider.getCurrentUserId();
    return switch (feature) {
      case "grammar" -> grammarRecordRepository.answersNewestFirst(userId).stream()
          .filter(r -> r.questionId() != null)
          .map(r -> new Attempt(r.questionId(), r.correct()))
          .toList();
      case "writing" -> writingRecordRepository.findByUserIdOrderByIdDesc(userId).stream()
          // prompt 列は "opinion:w0003" のように形式とお題IDを保存している
          .filter(r -> r.getPrompt() != null && r.getPrompt().contains(":"))
          .map(r -> new Attempt(r.getPrompt().substring(r.getPrompt().indexOf(':') + 1),
              r.getTotalScore() >= WRITING_PASS_SCORE))
          .toList();
      default -> practiceAttempts(practiceRecordRepository.findByUserIdAndFeatureOrderByIdDesc(userId, feature));
    };
  }

  /**
   * practice_records は設問1つにつき1行。セット問題は1回の解答で設問1から順に保存されるので、
   * 新しい順に読んで設問1の行で1回分を区切り、全問正解なら正解とする。
   */
  static List<Attempt> practiceAttempts(List<PracticeRecord> rowsNewestFirst) {
    List<Attempt> attempts = new ArrayList<>();
    Boolean allCorrect = null;
    for (PracticeRecord r : rowsNewestFirst) {
      if (r.getCorrect() != null) {
        allCorrect = (allCorrect == null || allCorrect) && r.getCorrect();
      }
      if (r.getQuestionNo() == 1) {
        attempts.add(new Attempt(r.getItemId(), allCorrect));
        allCorrect = null;
      }
    }
    return attempts;
  }
}
