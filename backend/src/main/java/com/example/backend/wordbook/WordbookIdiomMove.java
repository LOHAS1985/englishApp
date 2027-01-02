package com.example.backend.wordbook;

import com.example.backend.common.AppState;
import com.example.backend.common.AppStateRepository;
import com.example.backend.config.CurrentUserProvider;
import com.example.backend.idiom.IdiomBank;
import com.example.backend.idiom.IdiomProgress;
import com.example.backend.idiom.IdiomProgressRepository;
import com.example.backend.stats.StudyLogService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;

/**
 * 辞書の「単語帳に追加」などで単語帳に入ってしまったイディオムを、イディオムに移す(利用者の要望。2027-01-02)。
 * 対象は、利用者が登録した語のうちイディオムの一覧にある語句(took over のような変化形も)。色・重要語句・出題の記録を
 * イディオムに引き継ぎ、控え(wordbook_moved_words)を残して単語帳から消す。1回だけ行う(状態は app_state に残す)。
 */
@Component
public class WordbookIdiomMove {

  private static final Logger logger = LoggerFactory.getLogger(WordbookIdiomMove.class);

  static final String STATE_KEY = "wordbook.idiom.move";
  private static final String VERSION = "1";

  private final WordbookWordRepository words;
  private final WordbookMovedWordRepository moved;
  private final IdiomBank idioms;
  private final IdiomProgressRepository progresses;
  private final AppStateRepository states;
  private final CurrentUserProvider currentUserProvider;

  public WordbookIdiomMove(WordbookWordRepository words, WordbookMovedWordRepository moved, IdiomBank idioms,
      IdiomProgressRepository progresses, AppStateRepository states, CurrentUserProvider currentUserProvider) {
    this.words = words;
    this.moved = moved;
    this.idioms = idioms;
    this.progresses = progresses;
    this.states = states;
    this.currentUserProvider = currentUserProvider;
  }

  @Transactional
  public void runIfNeeded() {
    if (states.findById(STATE_KEY).map(AppState::getValue).filter(VERSION::equals).isPresent()) {
      return;
    }
    Long userId = currentUserProvider.getCurrentUserId();
    LocalDateTime now = LocalDateTime.now(StudyLogService.JST);
    List<IdiomBank.Idiom> all = idioms.all();
    for (WordbookWord word : words.findByUserIdOrderByIdAsc(userId)) {
      // 同梱の単語(複合名詞)と1語の単語は移さない
      if (word.getBundledId() != null || word.getWord().indexOf(' ') < 0) {
        continue;
      }
      List<IdiomBank.Idiom> matches = all.stream().filter(i -> WordForms.sameWord(i.phrase(), word.getWord())).toList();
      if (matches.isEmpty()) {
        continue;
      }
      for (IdiomBank.Idiom idiom : matches) {
        IdiomProgress progress = progresses.findByUserIdAndIdiomId(userId, idiom.id())
            .orElseGet(() -> new IdiomProgress(userId, idiom.id(), now));
        progress.takeOver(word.getColor(), word.isImportant(), word.getTimesAsked(), word.getTimesCorrect(),
            word.getReviewStage(), word.getNextDueDate(), word.getLastAskedAt(), now);
        progresses.save(progress);
      }
      moved.save(new WordbookMovedWord(word, matches.get(0).id(), now));
      words.delete(word);
      logger.info("単語帳の語句をイディオムに移しました: {}", word.getWord());
    }
    states.save(new AppState(STATE_KEY, VERSION));
  }
}
