package com.example.backend.wordbook;

import com.example.backend.idiom.IdiomBank;
import com.example.backend.config.CurrentUserProvider;
import com.example.backend.wordbook.BundledWordBank.Sense;
import com.example.backend.wordbook.WordbookWord.Source;
import com.example.backend.wordbook.dto.AddWordResponse;
import com.example.backend.wordbook.dto.SummaryView;
import com.example.backend.wordbook.dto.WordView;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Locale;
import java.util.Objects;
import java.util.TreeMap;

import static com.example.backend.stats.StudyLogService.JST;

/** 単語帳の登録・一覧・色・訳の管理。出題と解答は WordbookQuizService が扱う */
@Service
public class WordbookService {

  private static final int MAX_WORD_LENGTH = 60;

  private final WordbookWordRepository repository;
  private final DeletedBundledWordRepository deletedBundled;
  private final WordbookUnlockService unlocks;
  private final CurrentUserProvider currentUserProvider;
  private final BundledWordBank bundledWords;
  private final WordbookEnrichmentService enrichment;
  private final IdiomBank idioms;
  /** 一度に読み直す語の上限。これより多く変わったときは全語を読む */
  private static final int MAX_PARTIAL_RELOAD = 1_000;

  /**
   * 単語のキャッシュ。全語(約6,000語)は数 MB あり、読むたびに外部 DB の転送量を使うので、
   * 起動後は変わった語だけを読み直す。中の語は読むだけに使い、変えないこと
   * (変えるときは owned(id) で読み直した語を変えて保存する)
   */
  private volatile Snapshot snapshot;
  private final Object snapshotLock = new Object();

  /** DB の件数・最大 ID・最大の更新日時と、この実行での変更の番号。all は ID 順の全語、unlocked はそのうち解放済みの語 */
  private record Snapshot(Long userId, long count, long maxId, LocalDateTime maxUpdatedAt, long seq,
      List<WordbookWord> all, List<WordbookWord> unlocked) {

    boolean isCurrent(Long userId, WordbookWordRepository.Signature signature, long seq) {
      return this.userId.equals(userId) && this.seq == seq && count == signature.getCount()
          && maxId == signature.getMaxId() && Objects.equals(maxUpdatedAt, signature.getMaxUpdatedAt());
    }
  }

  public WordbookService(WordbookWordRepository repository, DeletedBundledWordRepository deletedBundled,
      WordbookUnlockService unlocks, CurrentUserProvider currentUserProvider, BundledWordBank bundledWords,
      WordbookEnrichmentService enrichment, IdiomBank idioms) {
    this.repository = repository;
    this.deletedBundled = deletedBundled;
    this.unlocks = unlocks;
    this.currentUserProvider = currentUserProvider;
    this.bundledWords = bundledWords;
    this.enrichment = enrichment;
    this.idioms = idioms;
  }

  /**
   * 品詞ごとの主な意味。同梱語にある語は同梱の問題集から引き(直したら次の起動で反映される)、
   * 無ければ、登録した語に Gemini で補った意味を使う
   */
  public List<Sense> sensesOf(WordbookWord word) {
    List<Sense> bundled = bundledWords.sensesOf(word.getBundledId(), word.getWord());
    return bundled.isEmpty() ? WordbookEnrichmentService.parseSenses(word.getSensesJson()) : bundled;
  }

  private WordView view(WordbookWord word) {
    return WordView.of(word, sensesOf(word));
  }

  /**
   * 出せる単語(解放済み。登録順)。出題も一覧もこの中から選ぶ。
   * 以前の版で解放前のまま残った同梱語は、ここを開くときに解放する(WordbookUnlockService)
   */
  public List<WordbookWord> ownedWords() {
    unlocks.releaseIfDue();
    return snapshot().unlocked();
  }

  /** 利用者の語すべて(解放前の同梱語を含む)。重複の確認に使う */
  List<WordbookWord> allOwnedWords() {
    return snapshot().all();
  }

  private Snapshot snapshot() {
    Long userId = currentUserProvider.getCurrentUserId();
    // 変更の番号と印を先に読んでから語を読む(読む間に語が変わっても、次の呼び出しで読み直される)
    long seq = WordbookChanges.seq();
    WordbookWordRepository.Signature signature = repository.signature(userId);
    Snapshot current = snapshot;
    if (current != null && current.isCurrent(userId, signature, seq)) {
      return current;
    }
    // 同時に何度も読まない(起動直後のウォームアップと画面の呼び出しが重なる)
    synchronized (snapshotLock) {
      seq = WordbookChanges.seq();
      signature = repository.signature(userId);
      current = snapshot;
      if (current != null && current.isCurrent(userId, signature, seq)) {
        return current;
      }
      Snapshot next = current == null ? null : reloadChanged(current, userId, signature, seq);
      if (next == null) {
        next = toSnapshot(userId, signature, seq, repository.findByUserIdOrderByIdAsc(userId));
      }
      snapshot = next;
      return next;
    }
  }

  /**
   * この実行で変えた語だけを読み直す。それで DB の印と合わないとき(DB を直接直したとき、
   * デプロイ中の古いサーバーが書いたときなど)は null を返し、全語を読み直させる
   */
  private Snapshot reloadChanged(Snapshot current, Long userId, WordbookWordRepository.Signature signature,
      long seq) {
    if (!current.userId().equals(userId)) {
      return null;
    }
    List<Long> changed = WordbookChanges.changedAfter(current.seq());
    if (changed.isEmpty() || changed.size() > MAX_PARTIAL_RELOAD) {
      return null;
    }
    TreeMap<Long, WordbookWord> all = new TreeMap<>();
    current.all().forEach(w -> all.put(w.getId(), w));
    changed.forEach(all::remove);
    repository.findAllById(changed).stream()
        .filter(w -> w.getUserId().equals(userId))
        .forEach(w -> all.put(w.getId(), w));
    long maxId = all.isEmpty() ? 0 : all.lastKey();
    LocalDateTime maxUpdatedAt = all.values().stream().map(WordbookWord::getUpdatedAt)
        .max(LocalDateTime::compareTo).orElse(null);
    if (all.size() != signature.getCount() || maxId != signature.getMaxId()
        || !Objects.equals(maxUpdatedAt, signature.getMaxUpdatedAt())) {
      return null;
    }
    return toSnapshot(userId, signature, seq, List.copyOf(all.values()));
  }

  private static Snapshot toSnapshot(Long userId, WordbookWordRepository.Signature signature, long seq,
      List<WordbookWord> all) {
    return new Snapshot(userId, signature.getCount(), signature.getMaxId(), signature.getMaxUpdatedAt(), seq,
        List.copyOf(all), all.stream().filter(WordbookWord::isUnlocked).toList());
  }

  public List<WordView> list(WordbookColor color, String query) {
    String q = query == null ? "" : WordForms.normalize(query);
    return ownedWords().stream()
        .filter(w -> color == null || w.getColor() == color)
        .filter(w -> q.isEmpty() || w.getWord().contains(q)
            || (w.getMeaningJa() != null && w.getMeaningJa().contains(q)))
        .map(this::view)
        .toList();
  }

  public SummaryView summary() {
    List<WordbookWord> words = ownedWords();
    LocalDate today = LocalDate.now(JST);
    // 出題できる語(訳が揃っている語)のうち、今日復習する語と、まだ一度も出していない語
    List<WordbookWord> ready = words.stream()
        .filter(WordbookWord::isTranslated).toList();
    return new SummaryView(
        words.size(),
        count(words, WordbookColor.NONE),
        count(words, WordbookColor.BLUE),
        count(words, WordbookColor.YELLOW),
        count(words, WordbookColor.RED),
        words.size() - ready.size(),
        ready.stream().filter(w -> w.isDue(today)).count(),
        ready.stream().filter(WordbookWord::isUnseen).count(),
        words.stream().filter(WordbookWord::isImportant).count());
  }

  public WordbookWord save(WordbookWord word) {
    return repository.save(word);
  }

  private static long count(List<WordbookWord> words, WordbookColor color) {
    return words.stream().filter(w -> w.getColor() == color).count();
  }

  /**
   * 単語を登録する。読解から登録するときは本文の文(exampleEn)と選んだ語(exampleAnswer)を送る。
   * 同じ語(変化形を含む)がすでにあれば追加せず、その語を返す。
   * 日本語訳は翻訳の調査(WordbookTranslationService)が後で付ける。
   */
  @Transactional
  public AddWordResponse add(String rawWord, String exampleEn, String exampleAnswer) {
    String word = normalizeWord(rawWord);
    // 解放前の同梱語とも比べる(同じ語を2つ持つと、一意の制約に当たるため)
    List<WordbookWord> words = allOwnedWords();
    for (WordbookWord existing : words) {
      if (WordForms.sameWord(existing.getWord(), word)) {
        return new AddWordResponse(false, view(existing));
      }
    }
    // イディオムの一覧にある語句は、どこから追加しても単語帳に入れない(利用者の要望。2027-01-02)
    if (word.indexOf(' ') > 0) {
      for (IdiomBank.Idiom idiom : idioms.all()) {
        if (WordForms.sameWord(idiom.phrase(), word)) {
          throw new IllegalArgumentException("「" + idiom.phrase() + "」はすでにイディオムにあります");
        }
      }
    }

    LocalDateTime now = LocalDateTime.now(JST);
    String answer = exampleAnswer == null ? "" : exampleAnswer.trim().toLowerCase(Locale.ROOT);
    String sentence = exampleEn == null || exampleEn.isBlank() ? null : exampleEn.trim();
    if (sentence != null && (answer.isEmpty() || !WordbookSentences.contains(sentence, answer))) {
      throw new IllegalArgumentException("選んだ語が例文の中に見つかりません");
    }
    // 文法・語彙の解説(日本語)から選んだ語は、日本語の文を例文にしない(穴埋めの問題文に日本語が出てしまう)。
    // 英語の部分が十分に長ければそれだけを使い、無ければ例文なしで登録する
    String example = sentence == null ? null : WordbookSentences.englishPart(sentence, answer);
    WordbookWord added = new WordbookWord(currentUserProvider.getCurrentUserId(), word,
        example != null ? Source.READING : Source.MANUAL, now);
    if (example != null) {
      added.setExample(example, answer);
    }
    WordbookWord saved = repository.save(added);
    // 例文・品詞・品詞ごとの意味を Gemini で補う。登録が確定してから裏で行う(応答を待たせない)
    Long id = saved.getId();
    if (TransactionSynchronizationManager.isSynchronizationActive()) {
      TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
        @Override
        public void afterCommit() {
          enrichment.enrichLater(id);
        }
      });
    } else {
      enrichment.enrichLater(id);
    }
    return new AddWordResponse(true, view(saved));
  }

  @Transactional
  public WordView setColor(Long id, String color) {
    WordbookWord word = owned(id);
    word.setColor(parseColor(color), LocalDateTime.now(JST));
    return view(repository.save(word));
  }

  @Transactional
  public WordView setImportant(Long id, boolean important) {
    WordbookWord word = owned(id);
    word.setImportant(important, LocalDateTime.now(JST));
    return view(repository.save(word));
  }

  /** 訳を直す。空にすると翌日の調査で取り直す */
  @Transactional
  public WordView setMeaning(Long id, String meaningJa) {
    WordbookWord word = owned(id);
    String trimmed = meaningJa == null || meaningJa.isBlank() ? null : meaningJa.trim();
    word.editMeaning(trimmed, LocalDateTime.now(JST));
    return view(repository.save(word));
  }

  /**
   * 例文を直す。例文の訳を空にすると翌日の調査で取り直す(取れるまで穴埋めには出さない)。
   * 空欄にする語は例文の中に単語として入っていなければならない。
   */
  @Transactional
  public WordView setExample(Long id, String exampleEn, String exampleAnswer, String exampleJa) {
    WordbookWord word = owned(id);
    String en = exampleEn == null ? "" : exampleEn.trim();
    String answer = exampleAnswer == null ? "" : exampleAnswer.trim().toLowerCase(Locale.ROOT);
    if (en.isEmpty()) {
      throw new IllegalArgumentException("例文を入力してください");
    }
    if (WordbookSentences.containsJapanese(en)) {
      throw new IllegalArgumentException("例文は英語だけで入力してください(日本語は例文の訳に書きます)");
    }
    if (!WordbookSentences.isSentence(en)) {
      throw new IllegalArgumentException("例文は英語の1文で入力してください(大文字で始めて . ! ? で終え、語を「/」で並べない)");
    }
    if (answer.isEmpty() || !WordbookSentences.contains(en, answer)) {
      throw new IllegalArgumentException("空欄にする語が例文の中に見つかりません");
    }
    if (!WordForms.sameWord(word.getWord(), answer)) {
      throw new IllegalArgumentException("空欄にする語は「" + word.getWord() + "」の形にしてください");
    }
    String ja = exampleJa == null || exampleJa.isBlank() ? null : exampleJa.trim();
    word.editExample(en, answer, ja, LocalDateTime.now(JST));
    return view(repository.save(word));
  }

  @Transactional
  public void delete(Long id) {
    WordbookWord word = owned(id);
    // 同梱の内容を更新しても、削除した同梱語は戻さない
    if (word.getBundledId() != null) {
      deletedBundled.save(new DeletedBundledWord(word.getUserId(), word.getBundledId()));
    }
    repository.delete(word);
  }

  /** 利用者の語だけを返す。他の語の ID を指定されても触れないようにする */
  WordbookWord owned(Long id) {
    Long userId = currentUserProvider.getCurrentUserId();
    return repository.findById(id)
        .filter(w -> w.getUserId().equals(userId))
        .orElseThrow(() -> new IllegalArgumentException("単語が見つかりません"));
  }

  static WordbookColor parseColor(String color) {
    try {
      return WordbookColor.valueOf(color == null ? "" : color.trim().toUpperCase(Locale.ROOT));
    } catch (IllegalArgumentException e) {
      throw new IllegalArgumentException("色は NONE・BLUE・YELLOW・RED のいずれかです");
    }
  }

  /**
   * 見出し語の正規化。英単語1語か、due to・as long as のような2語以上の語(WordForms.MAX_TOKENS 語まで)を受け付ける。
   * 語の間の空白は1つにそろえる。文は登録しない
   */
  static String normalizeWord(String raw) {
    String word = raw == null ? "" : raw.trim().toLowerCase(Locale.ROOT).replaceAll("\\s+", " ");
    if (word.isEmpty()) {
      throw new IllegalArgumentException("英単語を入力してください");
    }
    if (word.length() > MAX_WORD_LENGTH || !WordForms.isHeadword(word)) {
      throw new IllegalArgumentException("英単語か、" + WordForms.MAX_TOKENS + "語までの語句(英字)で入力してください");
    }
    return word;
  }
}
