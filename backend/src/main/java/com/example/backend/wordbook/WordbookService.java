package com.example.backend.wordbook;

import com.example.backend.common.SignatureCache;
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
  /**
   * 出せる単語の一覧のキャッシュ。出題1問ごと・一覧・統計のたびに全語(約6,000語)を DB から読むと、
   * CPU 0.1 の本番で待ちが長くなるので、語が変わるまで読み直さない。中の語は読むだけに使い、変えないこと
   * (変えるときは owned(id) で読み直した語を変えて保存する)
   */
  private final SignatureCache<List<WordbookWord>> ownedCache = new SignatureCache<>();

  /** キャッシュの印。DB の件数・最大 ID・最大の更新日時と、この実行での保存・削除の回数 */
  private record OwnedKey(Long userId, long count, long maxId, LocalDateTime maxUpdatedAt, long changes) {
  }

  public WordbookService(WordbookWordRepository repository, DeletedBundledWordRepository deletedBundled,
      WordbookUnlockService unlocks, CurrentUserProvider currentUserProvider, BundledWordBank bundledWords,
      WordbookEnrichmentService enrichment) {
    this.repository = repository;
    this.deletedBundled = deletedBundled;
    this.unlocks = unlocks;
    this.currentUserProvider = currentUserProvider;
    this.bundledWords = bundledWords;
    this.enrichment = enrichment;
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
    Long userId = currentUserProvider.getCurrentUserId();
    // 印を先に読んでから全件を読む(読む間に語が変わっても、次の呼び出しで印が変わって読み直される)
    long changes = WordbookWord.changeCount();
    WordbookWordRepository.Signature signature = repository.signature(userId);
    OwnedKey key = new OwnedKey(userId, signature.getCount(), signature.getMaxId(), signature.getMaxUpdatedAt(),
        changes);
    return ownedCache.get(key, () -> List.copyOf(
        repository.findByUserIdOrderByIdAsc(userId).stream().filter(WordbookWord::isUnlocked).toList()));
  }

  /** 利用者の語すべて(解放前の同梱語を含む)。重複の確認や、同梱語の投入に使う */
  List<WordbookWord> allOwnedWords() {
    return repository.findByUserIdOrderByIdAsc(currentUserProvider.getCurrentUserId());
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
        ready.stream().filter(WordbookWord::isUnseen).count());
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
