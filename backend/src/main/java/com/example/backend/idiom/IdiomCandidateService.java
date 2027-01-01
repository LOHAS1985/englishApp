package com.example.backend.idiom;

import com.example.backend.config.CurrentUserProvider;
import com.example.backend.idiom.dto.IdiomCandidateView;
import com.example.backend.stats.StudyLogService;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;
import java.util.regex.Pattern;

/** イディオムの追加候補の読み書き。意味と例文はここでは作らない(夜間の作業が確かめて一覧に足す) */
@Service
public class IdiomCandidateService {

  /** 2語以上の英語の語句(1語は単語帳で扱う) */
  private static final Pattern PHRASE = Pattern.compile("[A-Za-z][A-Za-z'.,-]*(?: [A-Za-z][A-Za-z'.,-]*)+");

  private final IdiomCandidateRepository repository;
  private final IdiomCandidateResults results;
  private final IdiomBank idiomBank;
  private final CurrentUserProvider currentUserProvider;

  public IdiomCandidateService(IdiomCandidateRepository repository, IdiomCandidateResults results,
      IdiomBank idiomBank, CurrentUserProvider currentUserProvider) {
    this.repository = repository;
    this.results = results;
    this.idiomBank = idiomBank;
    this.currentUserProvider = currentUserProvider;
  }

  /** 入れた順の新しいほうから */
  @Transactional(readOnly = true)
  public List<IdiomCandidateView> list() {
    return repository.findByUserIdOrderByIdDesc(currentUserProvider.getCurrentUserId()).stream().map(this::view)
        .toList();
  }

  /** 夜間の作業に渡す、まだ確かめていない語句(入れた順)。利用者は1人なので全件を見る */
  @Transactional(readOnly = true)
  public List<String> pendingPhrases() {
    return repository.findAll().stream()
        .sorted((a, b) -> Long.compare(a.getId(), b.getId()))
        .filter(c -> view(c).status().equals("PENDING"))
        .map(IdiomCandidate::getPhrase)
        .distinct()
        .toList();
  }

  /**
   * @throws IllegalArgumentException 入力が形に合わない、または一覧か候補にすでにある(画面に出す文言を持つ)
   */
  @Transactional
  public IdiomCandidateView add(String input) {
    String phrase = input == null ? "" : input.replace('’', '\'').strip().replaceAll("\\s+", " ");
    if (phrase.length() > 100 || !PHRASE.matcher(phrase).matches()) {
      throw new IllegalArgumentException("2語以上の英語を、100文字以内で入力してください");
    }
    if (inBank(phrase)) {
      throw new IllegalArgumentException("「" + phrase + "」はすでにイディオムの一覧にあります");
    }
    Long userId = currentUserProvider.getCurrentUserId();
    if (repository.findByUserIdOrderByIdDesc(userId).stream().anyMatch(c -> c.getPhrase().equalsIgnoreCase(phrase))) {
      throw new IllegalArgumentException("「" + phrase + "」はすでに候補に入っています");
    }
    return view(repository.save(new IdiomCandidate(userId, phrase, LocalDateTime.now(StudyLogService.JST))));
  }

  /** 候補から消す(一覧に足された語句は残る)。無ければ false */
  @Transactional
  public boolean delete(Long id) {
    Long userId = currentUserProvider.getCurrentUserId();
    return repository.findById(id).filter(c -> c.getUserId().equals(userId)).map(c -> {
      repository.delete(c);
      return true;
    }).orElse(false);
  }

  private boolean inBank(String phrase) {
    return idiomBank.all().stream().anyMatch(i -> i.phrase().equalsIgnoreCase(phrase));
  }

  private IdiomCandidateView view(IdiomCandidate candidate) {
    String phrase = candidate.getPhrase();
    return results.find(phrase)
        .map(r -> new IdiomCandidateView(candidate.getId(), phrase, r.result().equals("added") ? "ADDED" : "REJECTED",
            r.note()))
        .orElseGet(() -> new IdiomCandidateView(candidate.getId(), phrase, inBank(phrase) ? "ADDED" : "PENDING", null));
  }
}
