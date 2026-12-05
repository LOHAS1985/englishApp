package com.example.backend.mock;

import com.example.backend.common.ChoiceQuestionBank.ChoiceQuestion;
import com.example.backend.common.PracticeRecord;
import com.example.backend.common.PracticeRecordRepository;
import com.example.backend.common.QuestionSetBank;
import com.example.backend.common.QuestionSetBank.QuestionSet;
import com.example.backend.common.QuestionSetPractice;
import com.example.backend.config.CurrentUserProvider;
import com.example.backend.grammar.GrammarQuestionBank;
import com.example.backend.grammar.GrammarService;
import com.example.backend.grammar.dto.GrammarChoice;
import com.example.backend.listening.ListeningQuestionBank;
import com.example.backend.mock.dto.MockExamView;
import com.example.backend.mock.dto.MockExamView.Item;
import com.example.backend.mock.dto.MockExamView.Question;
import com.example.backend.mock.dto.MockExamView.Section;
import com.example.backend.mock.dto.MockHistoryItem;
import com.example.backend.mock.dto.MockResult;
import com.example.backend.mock.dto.MockSubmit;
import com.example.backend.reading.ReadingQuestionBank;
import com.example.backend.review.ReviewService;
import com.example.backend.stats.StudyLogService;
import com.example.backend.vocab.VocabQuestionBank;
import com.example.backend.writing.WritingPromptBank;
import com.example.backend.writing.WritingPromptBank.WritingPrompt;
import com.example.backend.writing.WritingService;
import com.example.backend.writing.dto.ScoreRequest;
import com.example.backend.writing.dto.ScoreResult;
import jakarta.annotation.PreDestroy;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Random;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.ThreadLocalRandom;

/**
 * TOEIC L&R の模試。本番と同じ区切り・制限時間で通して解き、採点して推定点を出す。
 * 出題の区切りは次の通り:
 * リスニング 45 分(Part 1・2・3・4 の計100問)、リーディング 75 分(Part 5・6・7 の計100問)。
 * 解答は区切りごとに送られ、採点・記録・学習ログはここで行う。
 *
 * 英検準1級の一次試験の模試もここで組む(exam = eiken)。筆記 90 分(語彙 18問・長文の語句空所補充 6問・
 * 長文の内容一致 7問・ライティング2題)のあとに、リスニング 30 分(29問)を解く。出題数は 2025年度の
 * 改定後の形式による(本番の問題数が変わったら EIKEN_* を直す)。ライティングは Gemini で採点する。
 */
@Service
public class MockExamService {

  static final String TYPE = "toeic-mock";
  static final String EXAM = "toeic";
  static final int LISTENING_MINUTES = 45;
  static final int READING_MINUTES = 75;
  /** Part 5 は1問ずつの問題集から選ぶ */
  static final int PART5_QUESTIONS = 30;
  static final String PART5 = "toeic-part5";
  /** 区切りの秒数の上限(これより長い値は送られても切り詰める) */
  static final int MAX_SECTION_SECONDS = 2 * 60 * 60;

  static final String EIKEN = "eiken";
  static final String EIKEN_TYPE = "eiken-mock";
  static final int EIKEN_READING_MINUTES = 90;
  static final int EIKEN_LISTENING_MINUTES = 30;
  /** 英検の大問1(語彙)の出題数 */
  static final int EIKEN_VOCAB_QUESTIONS = 18;
  static final String VOCAB = "vocab";
  /** 合格の目安(正答率 %)。MyPage の英検の進み具合(frontend の EIKEN_TARGET_PERCENT)と同じ値 */
  static final int EIKEN_TARGET_PERCENT = 70;

  /** 形式ごとの出題数 */
  record Part(String type, int questions) {
  }

  static final List<Part> LISTENING_PARTS = List.of(
      new Part("toeic-part1", 6), new Part("toeic-part2", 25), new Part("toeic-part3", 39), new Part("toeic-part4", 30));
  static final List<Part> READING_PARTS = List.of(new Part("toeic-part6", 16), new Part("toeic-part7", 54));
  static final List<Part> EIKEN_READING_PARTS = List.of(new Part("eiken-cloze", 6), new Part("eiken-long", 7));
  static final List<Part> EIKEN_LISTENING_PARTS = List.of(
      new Part("eiken-part1", 12), new Part("eiken-part2", 12), new Part("eiken-part3", 5));

  private final ListeningQuestionBank listeningBank;
  private final ReadingQuestionBank readingBank;
  private final GrammarQuestionBank grammarBank;
  private final VocabQuestionBank vocabBank;
  private final WritingPromptBank writingPrompts;
  private final QuestionSetPractice practice;
  private final GrammarService grammarService;
  private final WritingService writingService;
  private final PracticeRecordRepository recordRepository;
  private final ReviewService reviewService;
  private final StudyLogService studyLogService;
  private final CurrentUserProvider currentUserProvider;
  private final MockExamRepository repository;
  private final TransactionTemplate transactions;
  /** ライティング2題の採点(Gemini)を同時に行う。応答を待つ間、DB のトランザクションは開かない */
  private final ExecutorService writingExecutor = Executors.newVirtualThreadPerTaskExecutor();

  public MockExamService(ListeningQuestionBank listeningBank, ReadingQuestionBank readingBank,
      GrammarQuestionBank grammarBank, VocabQuestionBank vocabBank, WritingPromptBank writingPrompts,
      QuestionSetPractice practice, GrammarService grammarService, WritingService writingService,
      PracticeRecordRepository recordRepository, ReviewService reviewService, StudyLogService studyLogService,
      CurrentUserProvider currentUserProvider, MockExamRepository repository, TransactionTemplate transactions) {
    this.listeningBank = listeningBank;
    this.readingBank = readingBank;
    this.grammarBank = grammarBank;
    this.vocabBank = vocabBank;
    this.writingPrompts = writingPrompts;
    this.practice = practice;
    this.grammarService = grammarService;
    this.writingService = writingService;
    this.recordRepository = recordRepository;
    this.reviewService = reviewService;
    this.studyLogService = studyLogService;
    this.currentUserProvider = currentUserProvider;
    this.repository = repository;
    this.transactions = transactions;
  }

  @PreDestroy
  void shutdown() {
    writingExecutor.shutdownNow();
  }

  /** 新しい模試の問題一式を作る(毎回組み直す) */
  public MockExamView start(String exam) {
    if (exam != null && !exam.isBlank() && !exam.equals("toeic") && !exam.equals(EIKEN)) {
      throw new IllegalArgumentException("模試の種類が正しくありません: " + exam);
    }
    return EIKEN.equals(exam) ? generateEiken(ThreadLocalRandom.current()) : generate(ThreadLocalRandom.current());
  }

  /** 英検準1級の一次試験。筆記(語彙 → 長文 → ライティング)を90分、そのあとリスニングを30分 */
  MockExamView generateEiken(Random random) {
    List<Item> reading = new ArrayList<>();
    List<String> vocabIds = new ArrayList<>(vocabBank.ids());
    Collections.shuffle(vocabIds, random);
    for (String id : vocabIds.subList(0, Math.min(EIKEN_VOCAB_QUESTIONS, vocabIds.size()))) {
      vocabBank.findById(id).ifPresent(q -> reading.add(vocabItem(q)));
    }
    for (Part part : EIKEN_READING_PARTS) {
      for (QuestionSet set : MockSelection.chooseToTotal(setsOf(readingBank, part.type()), part.questions(),
          s -> s.questions().size(), random)) {
        reading.add(setItem("reading", set));
      }
    }
    for (String type : List.of("summary", "opinion")) {
      List<String> ids = writingPrompts.ids(type);
      writingPrompts.findById(ids.get(random.nextInt(ids.size()))).ifPresent(p -> reading.add(writingItem(p)));
    }

    List<Item> listening = new ArrayList<>();
    for (Part part : EIKEN_LISTENING_PARTS) {
      for (QuestionSet set : MockSelection.chooseToTotal(setsOf(listeningBank, part.type()), part.questions(),
          s -> s.questions().size(), random)) {
        listening.add(setItem("listening", set));
      }
    }
    return new MockExamView(EIKEN, List.of(
        new Section("reading", EIKEN_READING_MINUTES, reading),
        new Section("listening", EIKEN_LISTENING_MINUTES, listening)));
  }

  MockExamView generate(Random random) {
    List<Item> listening = new ArrayList<>();
    for (Part part : LISTENING_PARTS) {
      for (QuestionSet set : MockSelection.chooseToTotal(setsOf(listeningBank, part.type()), part.questions(),
          s -> s.questions().size(), random)) {
        listening.add(setItem("listening", set));
      }
    }

    List<Item> reading = new ArrayList<>();
    List<String> part5Ids = new ArrayList<>(grammarBank.ids());
    Collections.shuffle(part5Ids, random);
    for (String id : part5Ids.subList(0, Math.min(PART5_QUESTIONS, part5Ids.size()))) {
      grammarBank.findById(id).ifPresent(q -> reading.add(grammarItem(q)));
    }
    for (Part part : READING_PARTS) {
      for (QuestionSet set : MockSelection.chooseToTotal(setsOf(readingBank, part.type()), part.questions(),
          s -> s.questions().size(), random)) {
        reading.add(setItem("reading", set));
      }
    }

    return new MockExamView(List.of(
        new Section("listening", LISTENING_MINUTES, listening),
        new Section("reading", READING_MINUTES, reading)));
  }

  /**
   * 区切りごとの解答を採点し、記録・学習ログ・模試の結果を保存する。
   * 問題集から消えた問題は数えない。解答されていない設問は不正解として数える。
   * 保存は1つのトランザクションにする。途中で失敗したときに一部だけ保存されると、画面の再提出で記録が重複するため。
   * 英検のライティングは AI の応答を待つので、トランザクションの外で先に採点する(DB の接続を長く持たない)。
   */
  public MockResult submit(MockSubmit request) {
    boolean eiken = EIKEN.equals(request.exam());
    List<WritingGrade> writing = eiken ? scoreWriting(request) : List.of();
    return transactions.execute(status -> gradeAndSave(request, eiken, writing));
  }

  /** ライティング1題の採点結果。score が null なら採点できなかった(合計に入れない) */
  record WritingGrade(String type, String title, Integer score, String note) {
  }

  private static final int WRITING_MAX = 16;

  /** 英検のライティング(2題)を同時に採点する。答案が空なら 0 点、AI が失敗したら採点なし */
  private List<WritingGrade> scoreWriting(MockSubmit request) {
    List<CompletableFuture<WritingGrade>> futures = new ArrayList<>();
    for (MockSubmit.Section section : request.sections()) {
      for (MockSubmit.Answer item : section.items()) {
        if (!"writing".equals(item.feature())) {
          continue;
        }
        Optional<WritingPrompt> prompt = writingPrompts.findById(item.id());
        if (prompt.isEmpty()) {
          continue;
        }
        String essay = item.answers() == null || item.answers().isEmpty() || item.answers().get(0) == null ? ""
            : item.answers().get(0).trim();
        futures.add(CompletableFuture.supplyAsync(() -> scoreOneEssay(prompt.get(), essay), writingExecutor));
      }
    }
    return futures.stream().map(CompletableFuture::join).toList();
  }

  private WritingGrade scoreOneEssay(WritingPrompt p, String essay) {
    String type = "eiken-" + p.type();
    if (essay.isEmpty()) {
      return new WritingGrade(type, p.topic(), 0, "答案がありませんでした");
    }
    try {
      ScoreResult scored = writingService.scoreAnswer(new ScoreRequest(p.id(), essay, null));
      return new WritingGrade(type, p.topic(), scored.getTotal(), null);
    } catch (RuntimeException e) {
      // 採点に失敗しても、ほかの区切りの採点・記録は止めない(ライティングだけ「採点できなかった」と出す)
      return new WritingGrade(type, p.topic(), null,
          e instanceof IllegalArgumentException ? e.getMessage() : "AI が採点できませんでした。ライティングの練習で、もう一度採点してください");
    }
  }

  private MockResult gradeAndSave(MockSubmit request, boolean eiken, List<WritingGrade> writing) {
    // 区切りごとの集計: 0 = 正解数, 1 = 設問数, 2 = 秒数
    Map<String, int[]> skills = new LinkedHashMap<>();
    skills.put("listening", new int[3]);
    skills.put("reading", new int[3]);
    // 形式ごとの集計: 0 = 正解数, 1 = 設問数
    Map<String, int[]> parts = new LinkedHashMap<>();

    for (MockSubmit.Section section : request.sections()) {
      int[] skill = skills.get(section.skill());
      if (skill == null) {
        continue;
      }
      skill[2] += clampSeconds(section.durationSeconds());
      for (MockSubmit.Answer item : section.items()) {
        if (!"writing".equals(item.feature())) {
          gradeItem(item, skills, parts);
        }
      }
    }

    int[] listening = skills.get("listening");
    int[] reading = skills.get("reading");
    // TOEIC は推定点(参考値)、英検は推定点の換算が無いので正答率(%)を入れる
    int listeningScore = eiken ? percent(listening[0], listening[1]) : ToeicEstimate.scaled(listening[0], listening[1]);
    int readingScore = eiken ? percent(reading[0], reading[1]) : ToeicEstimate.scaled(reading[0], reading[1]);
    Long userId = currentUserProvider.getCurrentUserId();
    MockExam exam = new MockExam(userId, eiken ? EIKEN : EXAM, listening[0], listening[1], reading[0], reading[1],
        listeningScore, readingScore, listening[2], reading[2], LocalDateTime.now(StudyLogService.JST));
    // 合計に入れるのは採点できた題だけ(AI の失敗で、点が低く出たり、片方だけの合計になったりしないように)
    List<WritingGrade> scoredWriting = writing.stream().filter(w -> w.score() != null).toList();
    if (eiken && !scoredWriting.isEmpty()) {
      exam.setWriting(scoredWriting.stream().mapToInt(WritingGrade::score).sum(), scoredWriting.size() * WRITING_MAX);
    }
    MockExam saved = repository.save(exam);

    // 区切りは1行の学習ログにする(設問ごとに書くと、模試の時間が解答の回数に分かれてしまうため)
    String itemId = "mock-" + saved.getId();
    String logType = eiken ? EIKEN_TYPE : TYPE;
    if (listening[1] > 0) {
      studyLogService.logSession("listening", logType, itemId, listening[0], listening[1], listening[2]);
    }
    if (reading[1] > 0) {
      studyLogService.logSession("reading", logType, itemId, reading[0], reading[1], reading[2]);
    }

    List<MockResult.Part> partResults = parts.entrySet().stream()
        .map(e -> new MockResult.Part(e.getKey(), e.getValue()[0], e.getValue()[1]))
        .toList();
    if (eiken) {
      int correct = listening[0] + reading[0];
      int total = listening[1] + reading[1];
      return new MockResult(saved.getId(),
          new MockResult.Section("listening", listening[0], listening[1], listeningScore, EIKEN_TARGET_PERCENT,
              listening[2]),
          new MockResult.Section("reading", reading[0], reading[1], readingScore, EIKEN_TARGET_PERCENT, reading[2]),
          percent(correct, total), EIKEN_TARGET_PERCENT, partResults, EIKEN,
          writing.stream()
              .map(w -> new MockResult.Writing(w.type(), w.title(), w.score() == null ? 0 : w.score(), WRITING_MAX,
                  w.score() != null, w.note()))
              .toList());
    }
    return new MockResult(
        saved.getId(),
        new MockResult.Section("listening", listening[0], listening[1], listeningScore,
            ToeicEstimate.TARGET_LISTENING, listening[2]),
        new MockResult.Section("reading", reading[0], reading[1], readingScore,
            ToeicEstimate.TARGET_READING, reading[2]),
        listeningScore + readingScore,
        ToeicEstimate.TARGET_TOTAL,
        partResults);
  }

  private static int percent(int correct, int total) {
    return total == 0 ? 0 : Math.round(correct * 100f / total);
  }

  /** 過去の模試の結果(新しい順) */
  public List<MockHistoryItem> history(String exam) {
    String kind = EIKEN.equals(exam) ? EIKEN : EXAM;
    return repository.findTop20ByUserIdAndExamOrderByIdDesc(currentUserProvider.getCurrentUserId(), kind).stream()
        .map(MockHistoryItem::from)
        .toList();
  }

  /** 1つの文章・音声(または Part 5 の1問)を採点する。区切りは問題の種類(音声か読解か)で決める */
  private void gradeItem(MockSubmit.Answer item, Map<String, int[]> skills, Map<String, int[]> parts) {
    boolean grammar = "grammar".equals(item.feature());
    int[] skill = skills.get("listening".equals(item.feature()) ? "listening" : "reading");
    if (VOCAB.equals(item.feature())) {
      vocabBank.findById(item.id()).ifPresent(q -> {
        String first = item.answers() == null || item.answers().isEmpty() || item.answers().get(0) == null ? ""
            : item.answers().get(0).trim().toUpperCase();
        boolean correct = q.answer().equals(first);
        recordRepository.save(new PracticeRecord(currentUserProvider.getCurrentUserId(), VOCAB, q.id(), 1,
            first.isEmpty() ? null : first, correct));
        reviewService.record(VOCAB, q.id(), correct, LocalDateTime.now(StudyLogService.JST));
        add(skill, parts, VOCAB, correct ? 1 : 0, 1);
      });
      return;
    }
    if (grammar) {
      grammarBank.findById(item.id()).ifPresent(q -> {
        String first = item.answers() == null || item.answers().isEmpty() ? "" : item.answers().get(0);
        boolean correct = grammarService.saveRecord(q, first == null ? "" : first.trim().toUpperCase());
        add(skill, parts, PART5, correct ? 1 : 0, 1);
      });
      return;
    }
    QuestionSetBank bank = "listening".equals(item.feature()) ? listeningBank : readingBank;
    bank.findById(item.id()).ifPresent(set -> {
      List<QuestionSetPractice.SetQuestionResult> results = practice.scoreAndRecord(item.feature(), set,
          item.answers());
      int correct = (int) results.stream().filter(QuestionSetPractice.SetQuestionResult::correct).count();
      add(skill, parts, set.type(), correct, set.questions().size());
    });
  }

  private static void add(int[] skill, Map<String, int[]> parts, String type, int correct, int total) {
    skill[0] += correct;
    skill[1] += total;
    int[] part = parts.computeIfAbsent(type, k -> new int[2]);
    part[0] += correct;
    part[1] += total;
  }

  static int clampSeconds(Integer seconds) {
    return StudyLogService.clampSeconds(seconds, MAX_SECTION_SECONDS);
  }

  private static List<QuestionSet> setsOf(QuestionSetBank bank, String type) {
    return bank.all().stream().filter(s -> s.type().equals(type)).toList();
  }

  /**
   * セット問題を画面用の形にする。音声だけの形式は文字を渡さず、リスニングは題名も出さない
   * (練習画面と同じ。内容が分かってしまうため)。
   */
  private static Item setItem(String feature, QuestionSet set) {
    boolean audioOnly = QuestionSetPractice.isAudioOnly(set.type());
    List<Question> questions = set.questions().stream()
        .map(q -> audioOnly
            ? new Question("", q.choices().stream().map(c -> "").toList())
            : new Question(q.question(), q.choices()))
        .toList();
    boolean listening = "listening".equals(feature);
    return new Item(feature, set.id(), set.type(), listening ? null : set.title(),
        listening ? null : set.passage(), set.situation(), set.graphic(), set.image(), questions);
  }

  /** 英検の大問1(語彙)。Part 5 と同じ、1問ずつの4択 */
  private static Item vocabItem(ChoiceQuestion q) {
    List<String> texts = q.choices().stream().map(GrammarChoice::text).toList();
    return new Item(VOCAB, q.id(), VOCAB, null, q.sentence(), null, null, null, List.of(new Question("", texts)));
  }

  /**
   * 英検のライティング1題。題は title、要約の記事は passage、指示文とポイントは situation に入れる。
   * 答えは選択肢の無い1問(文章)で受ける
   */
  private static Item writingItem(WritingPrompt p) {
    String situation = p.isSummary() ? p.instruction()
        : p.instruction() + "\nPOINTS: " + String.join(", ", p.points() == null ? List.of() : p.points());
    return new Item("writing", p.id(), "eiken-" + p.type(), p.topic(), p.passage(), situation, null, null,
        List.of(new Question("", List.of())));
  }

  private static Item grammarItem(ChoiceQuestion q) {
    List<String> texts = q.choices().stream().map(GrammarChoice::text).toList();
    return new Item("grammar", q.id(), PART5, null, q.sentence(), null, null, null, List.of(new Question("", texts)));
  }
}
