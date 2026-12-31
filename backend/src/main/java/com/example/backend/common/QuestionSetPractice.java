package com.example.backend.common;

import com.example.backend.common.QuestionSetBank.QuestionSet;
import com.example.backend.common.QuestionSetBank.SetImage;
import com.example.backend.common.QuestionSetBank.SetQuestion;
import com.example.backend.config.CurrentUserProvider;
import com.example.backend.review.ReviewService;
import com.example.backend.stats.StudyLogService;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;

/** セット問題の出題(正解を隠した形への変換)と採点・記録。リーディングとリスニングで共通 */
@Service
public class QuestionSetPractice {

  /** 解答前に画面へ渡す形。正解・解説・リスニングの台本は含めない */
  /**
   * @param difficulty 1=基礎 / 2=標準 / 3=発展
   * @param theme      話題(英検の長文・説明文のみ。無ければ null)
   */
  public record QuestionSetView(
      String id,
      String type,
      String title,
      String passage,
      String situation,
      String graphic,
      List<SetQuestionView> questions,
      int difficulty,
      String theme,
      SetImage image) {
  }

  public record SetQuestionView(String question, List<String> choices) {
  }

  /**
   * @param durationSeconds 出題から解答までの秒数(学習時間の記録用)
   * @param clientRequestId 画面の送信待ちの列が付ける解答ごとの ID。再送で二重に保存しないために使う(無ければ null)
   * @param answeredAt      解いた時刻。送信が遅れても、解いた日に数えるために使う(無ければ受信時刻)
   * @param questionNo      セットの中の1問だけを解いたときの設問番号(1 始まり。TOEIC Part 2 は画面で1問ずつ出す)。
   *                        無ければセットの全問。answers はその1問の解答だけを入れる
   */
  public record SetAnswerRequest(String setId, List<String> answers, Integer durationSeconds,
      String clientRequestId, Instant answeredAt, Integer questionNo) {

    public SetAnswerRequest(String setId, List<String> answers, Integer durationSeconds, String clientRequestId,
        Instant answeredAt) {
      this(setId, answers, durationSeconds, clientRequestId, answeredAt, null);
    }
  }

  public record SetQuestionResult(boolean correct, String selected, String answer, String explanation) {
  }

  public record SetAnswerResult(
      int score,
      int total,
      List<SetQuestionResult> results,
      String script,
      String translation) {
  }

  /** 問いかけと選択肢を音声だけで出す形式(TOEIC Part 1・2)。解答前は文字を渡さない */
  private static final Set<String> AUDIO_ONLY_TYPES = Set.of("toeic-part1", "toeic-part2");

  /** 問いかけと選択肢が音声だけの形式か(解答前に文字を渡さないための判定。模試も同じ判定を使う) */
  public static boolean isAudioOnly(String type) {
    return AUDIO_ONLY_TYPES.contains(type);
  }

  private final PracticeRecordRepository recordRepository;
  private final CurrentUserProvider currentUserProvider;
  private final StudyLogService studyLogService;
  private final ReviewService reviewService;

  public QuestionSetPractice(PracticeRecordRepository recordRepository, CurrentUserProvider currentUserProvider,
      StudyLogService studyLogService, ReviewService reviewService) {
    this.recordRepository = recordRepository;
    this.currentUserProvider = currentUserProvider;
    this.studyLogService = studyLogService;
    this.reviewService = reviewService;
  }

  /** 復習の対象にする機能(間違えた設問を、間隔を置いて出し直す) */
  static final List<String> REVIEW_FEATURES = List.of("reading", "listening");

  /**
   * 復習日になっている設問を含むセットの ID(復習日が古い順)。表示中のセット(exclude)以外を返す。
   * @throws IllegalArgumentException 今日の復習がもう無いとき
   */
  public String dueSetId(QuestionSetBank bank, String feature, String exclude) {
    return reviewService.dueIds(feature).stream()
        .map(QuestionSetPractice::setIdOf)
        .filter(id -> !id.equals(exclude))
        .filter(id -> bank.findById(id).isPresent())
        .findFirst()
        .orElseThrow(() -> new IllegalArgumentException("今日の復習はすべて終わりました"));
  }

  /**
   * 復習日になっている設問(復習日が古い順の先頭)。exclude は表示中のセットの ID か、設問の ID(セットID-設問番号)。
   * @throws IllegalArgumentException 今日の復習がもう無いとき
   */
  public Map<String, String> dueQuestion(QuestionSetBank bank, String feature, String exclude) {
    String itemId = reviewService.dueIds(feature).stream()
        .filter(id -> !id.equals(exclude) && !setIdOf(id).equals(exclude))
        .filter(id -> bank.findById(setIdOf(id)).isPresent())
        .findFirst()
        .orElseThrow(() -> new IllegalArgumentException("今日の復習はすべて終わりました"));
    return Map.of("setId", setIdOf(itemId), "questionNo", itemId.substring(itemId.lastIndexOf('-') + 1));
  }

  /** 復習の item_id(セットID-設問番号)からセットIDを取り出す */
  public static String setIdOf(String reviewItemId) {
    int dash = reviewItemId.lastIndexOf('-');
    return dash < 0 ? reviewItemId : reviewItemId.substring(0, dash);
  }

  public QuestionSetView toView(QuestionSetBank bank, QuestionSet set) {
    boolean audioOnly = isAudioOnly(set.type());
    List<SetQuestionView> questions = set.questions().stream()
        .map(q -> audioOnly
            ? new SetQuestionView("", q.choices().stream().map(c -> "").toList())
            : new SetQuestionView(q.question(), q.choices()))
        .toList();
    return new QuestionSetView(set.id(), set.type(), set.title(), set.passage(), set.situation(), set.graphic(),
        questions, bank.difficulty(set.id()), set.theme(), set.image());
  }

  /** この解答を、すでに保存したか(画面の送信待ちの列が再送したとき)。保存済みなら記録を追加しない */
  public boolean isDuplicate(SetAnswerRequest request) {
    return studyLogService.isRecorded(request.clientRequestId());
  }

  /**
   * 採点し、設問ごとに記録を保存する。記録・学習ログを1つのトランザクションにする
   * (途中で失敗して一部だけ保存されると、再送で重複するため)。
   * すでに保存した解答(同じ clientRequestId の再送)は、記録を追加せず採点結果だけ返す。
   */
  @Transactional
  public SetAnswerResult grade(QuestionSetBank bank, String feature, SetAnswerRequest request) {
    QuestionSet set = bank.findById(request.setId())
        .orElseThrow(() -> new QuestionNotFoundException("問題が見つかりません。再度出題してください。"));
    Integer questionNo = request.questionNo();
    if (questionNo != null && (questionNo < 1 || questionNo > set.questions().size())) {
      throw new IllegalArgumentException("設問番号が正しくありません: " + questionNo);
    }
    // 解く範囲は、全問か、指定された1問(first は 0 始まりの先頭の位置)
    int first = questionNo == null ? 0 : questionNo - 1;
    int total = questionNo == null ? set.questions().size() : 1;
    boolean duplicate = isDuplicate(request);
    LocalDateTime answeredAt = StudyLogService.answeredAt(request.answeredAt());
    List<SetQuestionResult> results = duplicate
        ? score(set, first, total, request.answers())
        : scoreAndRecord(feature, set, first, total, request.answers());
    int score = (int) results.stream().filter(SetQuestionResult::correct).count();
    if (!duplicate) {
      studyLogService.log(feature, set.type(), set.id(), score, total, request.durationSeconds(),
          request.clientRequestId(), answeredAt);
    }
    return new SetAnswerResult(score, total, results, set.script(), set.translation());
  }

  /**
   * 設問ごとに採点し、解答記録(PracticeRecord)を保存する。学習ログは書かない(模試は区切りごとに別に書く)。
   * 解答が足りない設問は未解答(selected 無し・不正解)として扱う。
   */
  public List<SetQuestionResult> scoreAndRecord(String feature, QuestionSet set, List<String> answers) {
    return scoreAndRecord(feature, set, 0, set.questions().size(), answers);
  }

  private List<SetQuestionResult> scoreAndRecord(String feature, QuestionSet set, int first, int total,
      List<String> answers) {
    Long userId = currentUserProvider.getCurrentUserId();
    List<SetQuestionResult> results = score(set, first, total, answers);
    for (int i = 0; i < results.size(); i++) {
      String selected = results.get(i).selected();
      int questionNo = first + i + 1;
      recordRepository.save(new PracticeRecord(userId, feature, set.id(), questionNo,
            selected.isEmpty() ? null : selected, results.get(i).correct()));
      // 間違えた設問は復習に登録する(正解すると、復習の間隔が延びる・覚えたら外れる)
      if (REVIEW_FEATURES.contains(feature)) {
        reviewService.record(feature, set.id() + "-" + questionNo, results.get(i).correct(),
            LocalDateTime.now(StudyLogService.JST));
      }
    }
    return results;
  }

  /** 設問ごとの採点だけを行う(保存しない)。answers は first 番目の設問からの解答 */
  private static List<SetQuestionResult> score(QuestionSet set, int first, int total, List<String> answers) {
    List<String> given = answers == null ? List.of() : answers;
    List<SetQuestionResult> results = new ArrayList<>();
    for (int i = 0; i < total; i++) {
      SetQuestion q = set.questions().get(first + i);
      String selected = i < given.size() && given.get(i) != null ? given.get(i).trim().toUpperCase() : "";
      results.add(new SetQuestionResult(q.answer().equalsIgnoreCase(selected), selected, q.answer(), q.explanation()));
    }
    return results;
  }
}
