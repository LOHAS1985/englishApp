package com.example.backend.wordbook;

import com.example.backend.common.AppStateRepository;
import com.example.backend.config.CurrentUserProvider;
import com.example.backend.idiom.IdiomBank;
import com.example.backend.idiom.IdiomProgress;
import com.example.backend.idiom.IdiomProgressRepository;
import com.example.backend.stats.StudyLogService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;

import java.time.LocalDateTime;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/** 単語帳に入ったイディオムを、色と重要語句を引き継いでイディオムに移す */
@SpringBootTest
class WordbookIdiomMoveTests {

  @Autowired
  private WordbookIdiomMove move;
  @Autowired
  private WordbookWordRepository words;
  @Autowired
  private WordbookService wordService;
  @Autowired
  private WordbookMovedWordRepository moved;
  @Autowired
  private IdiomBank idioms;
  @Autowired
  private IdiomProgressRepository progresses;
  @Autowired
  private AppStateRepository states;
  @Autowired
  private CurrentUserProvider currentUserProvider;

  private WordbookWord add(String text) {
    return words.save(new WordbookWord(currentUserProvider.getCurrentUserId(), text, WordbookWord.Source.MANUAL,
        LocalDateTime.now(StudyLogService.JST)));
  }

  @Test
  void movesIdiomsOutOfTheWordbookOnceKeepingTheColorAndTheImportantMark() {
    Long userId = currentUserProvider.getCurrentUserId();
    IdiomBank.Idiom giveUp = idioms.all().stream().filter(i -> i.phrase().equals("give up")).findFirst().orElseThrow();
    WordbookWord idiom = add("gave up");
    idiom.setColor(WordbookColor.YELLOW, LocalDateTime.now(StudyLogService.JST));
    idiom.setImportant(true, LocalDateTime.now(StudyLogService.JST));
    idiom = words.save(idiom);
    WordbookWord other = add("zebra crossing of my own");
    states.deleteById(WordbookIdiomMove.STATE_KEY);

    move.runIfNeeded();

    assertThat(words.findById(idiom.getId())).isEmpty();
    assertThat(words.findById(other.getId())).isPresent();
    IdiomProgress progress = progresses.findByUserIdAndIdiomId(userId, giveUp.id()).orElseThrow();
    assertThat(progress.getColor()).isEqualTo(WordbookColor.YELLOW);
    assertThat(progress.isImportant()).isTrue();
    assertThat(moved.findAll()).anyMatch(m -> m.getWord().equals("gave up") && m.getIdiomId().equals(giveUp.id()));

    // 1回だけ。そのあと単語帳に入れた語は移さない
    WordbookWord later = add("give up");
    move.runIfNeeded();
    assertThat(words.findById(later.getId())).isPresent();

    words.delete(later);
    words.delete(other);
    progresses.delete(progress);
  }

  @Test
  void refusesToAddAnIdiomToTheWordbook() {
    long before = words.count();

    assertThatThrownBy(() -> wordService.add("gave up", "He gave up smoking last year.", "gave up"))
        .isInstanceOf(IllegalArgumentException.class)
        .hasMessage("「give up」はすでにイディオムにあります");
    assertThat(words.count()).isEqualTo(before);
  }
}
