package com.example.backend.idiom;

import com.example.backend.config.CurrentUserProvider;
import com.example.backend.idiom.IdiomBank.Idiom;
import com.example.backend.idiom.dto.UserIdiomRequest;
import com.example.backend.stats.StudyLogService;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;
import java.util.regex.Pattern;

/**
 * 利用者が追加したイディオムの読み書きと、ID からの検索(同梱の一覧と追加分の両方を見る)。
 * 同梱の一覧は {@link IdiomBank} が持ち、追加分だけを DB に置く
 */
@Service
public class UserIdiomService {

  /** 追加分の ID の頭。同梱の一覧の ID(i001 など)と重ならないようにする */
  static final String ID_PREFIX = "u";

  /** 2語以上の語句(1語は単語帳で扱う) */
  private static final Pattern PHRASE = Pattern.compile("[A-Za-z][A-Za-z'.,-]*(?: [A-Za-z][A-Za-z'.,-]*)+");
  private static final Pattern MARK = Pattern.compile("\\*\\*[^*]+\\*\\*");

  private final UserIdiomRepository repository;
  private final IdiomProgressRepository progressRepository;
  private final IdiomBank idiomBank;
  private final CurrentUserProvider currentUserProvider;

  public UserIdiomService(UserIdiomRepository repository, IdiomProgressRepository progressRepository,
      IdiomBank idiomBank, CurrentUserProvider currentUserProvider) {
    this.repository = repository;
    this.progressRepository = progressRepository;
    this.idiomBank = idiomBank;
    this.currentUserProvider = currentUserProvider;
  }

  @Transactional(readOnly = true)
  public List<Idiom> list() {
    return repository.findByUserIdOrderById(currentUserProvider.getCurrentUserId()).stream()
        .map(UserIdiom::toIdiom).toList();
  }

  /** 同梱の一覧か、追加分から ID で引く */
  @Transactional(readOnly = true)
  public Optional<Idiom> findById(String id) {
    if (id == null) {
      return Optional.empty();
    }
    return idiomBank.findById(id).or(() -> findOwn(id).map(UserIdiom::toIdiom));
  }

  /**
   * @throws IllegalArgumentException 入力が形に合わない、または同じ語句がすでにある(画面に出す文言を持つ)
   */
  @Transactional
  public Idiom add(UserIdiomRequest request) {
    String phrase = clean(request.phrase()).replace('’', '\'');
    String meaningJa = clean(request.meaningJa());
    String example = clean(request.example()).replace('’', '\'');
    String exampleJa = clean(request.exampleJa());
    if (phrase.length() > 100 || !PHRASE.matcher(phrase).matches()) {
      throw new IllegalArgumentException("語句は、2語以上の英語で100文字以内にしてください");
    }
    if (meaningJa.isEmpty() || meaningJa.length() > 200) {
      throw new IllegalArgumentException("意味は、200文字以内で入力してください");
    }
    if (example.length() > 300 || exampleJa.length() > 300) {
      throw new IllegalArgumentException("例文と訳は、300文字以内にしてください");
    }
    if (!example.isEmpty() && MARK.matcher(example).results().count() != 1) {
      throw new IllegalArgumentException("例文の中で、空欄にする語句を1か所だけ **…** で囲んでください");
    }
    Long userId = currentUserProvider.getCurrentUserId();
    if (idiomBank.all().stream().anyMatch(i -> i.phrase().equalsIgnoreCase(phrase))
        || repository.findByUserIdOrderById(userId).stream().anyMatch(i -> i.getPhrase().equalsIgnoreCase(phrase))) {
      throw new IllegalArgumentException("「" + phrase + "」はすでにイディオムの一覧にあります");
    }
    return repository.save(new UserIdiom(userId, phrase, meaningJa, example, exampleJa,
        LocalDateTime.now(StudyLogService.JST))).toIdiom();
  }

  /** 追加分を消す(色と復習の状態も)。同梱の一覧の語句は消せない。無ければ false */
  @Transactional
  public boolean delete(String id) {
    Optional<UserIdiom> own = findOwn(id);
    if (own.isEmpty()) {
      return false;
    }
    progressRepository.findByUserIdAndIdiomId(currentUserProvider.getCurrentUserId(), id)
        .ifPresent(progressRepository::delete);
    repository.delete(own.get());
    return true;
  }

  private Optional<UserIdiom> findOwn(String id) {
    if (!id.matches(ID_PREFIX + "\\d{1,18}")) {
      return Optional.empty();
    }
    return repository.findByIdAndUserId(Long.parseLong(id.substring(ID_PREFIX.length())),
        currentUserProvider.getCurrentUserId());
  }

  private static String clean(String s) {
    return s == null ? "" : s.strip().replaceAll("\\s+", " ");
  }
}
