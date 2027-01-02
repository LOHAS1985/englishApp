package com.example.backend.wordbook;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

/** 出せる単語の一覧は、語が変わるまで DB から読み直さない。変わったら(色・解答・登録・削除)すぐ反映する */
@SpringBootTest
class WordbookOwnedCacheTests {

  @Autowired
  private WordbookService wordService;
  @Autowired
  private WordbookQuizService quizService;
  @Autowired
  private org.springframework.jdbc.core.JdbcTemplate jdbc;

  @Test
  void returnsTheSameListUntilAWordChanges() {
    List<WordbookWord> first = wordService.ownedWords();
    assertThat(wordService.ownedWords()).isSameAs(first);
  }

  @Test
  void colorChangeIsSeenAtOnce() {
    WordbookWord word = wordService.ownedWords().getFirst();
    WordbookColor next = word.getColor() == WordbookColor.RED ? WordbookColor.BLUE : WordbookColor.RED;

    wordService.setColor(word.getId(), next.name());

    assertThat(wordService.ownedWords()).filteredOn(w -> w.getId().equals(word.getId())).singleElement()
        .extracting(WordbookWord::getColor).isEqualTo(next);
    assertThat(wordService.list(next, null)).anyMatch(v -> v.id().equals(word.getId()));
  }

  @Test
  void addedAndDeletedWordsAreSeenAtOnce() {
    int before = wordService.ownedWords().size();

    Long id = wordService.add("zyzzyva", null, null).word().id();
    assertThat(wordService.ownedWords()).hasSize(before + 1).anyMatch(w -> w.getId().equals(id));

    wordService.delete(id);
    assertThat(wordService.ownedWords()).hasSize(before).noneMatch(w -> w.getId().equals(id));
  }

  @Test
  void answerIsCountedInTheNextQuestionPool() {
    var question = quizService.choiceQuestion(java.util.Set.of(), false);
    int askedBefore = asked(question.wordId());

    quizService.answerChoice(new com.example.backend.wordbook.dto.ChoiceAnswerRequest(question.wordId(),
        question.answer(), 3));

    assertThat(asked(question.wordId())).isEqualTo(askedBefore + 1);
  }

  @Test
  void onlyChangedWordsAreReloaded() {
    List<WordbookWord> before = wordService.ownedWords();
    var question = quizService.choiceQuestion(java.util.Set.of(), false);

    quizService.answerChoice(new com.example.backend.wordbook.dto.ChoiceAnswerRequest(question.wordId(),
        question.answer(), 3));
    List<WordbookWord> after = wordService.ownedWords();

    // 答えた語だけが読み直され、ほかの語はキャッシュのまま(全語を読み直さない)
    assertThat(after).hasSameSizeAs(before);
    for (int i = 0; i < after.size(); i++) {
      if (after.get(i).getId().equals(question.wordId())) {
        assertThat(after.get(i)).isNotSameAs(before.get(i));
      } else {
        assertThat(after.get(i)).isSameAs(before.get(i));
      }
    }
  }

  @Test
  void changesFromOutsideThisServerReloadEveryWord() {
    List<WordbookWord> before = wordService.ownedWords();
    // 別のサーバーや DB の画面からの変更の代わりに、JPA の控えを通らない SQL で直す
    Long id = before.getFirst().getId();
    jdbc.update("update wordbook_words set meaning_ja = ?, updated_at = ? where id = ?", "外からの訳",
        java.time.LocalDateTime.now().plusYears(1), id);
    try {
      assertThat(wordService.ownedWords()).filteredOn(w -> w.getId().equals(id)).singleElement()
          .extracting(WordbookWord::getMeaningJa).isEqualTo("外からの訳");
    } finally {
      jdbc.update("update wordbook_words set meaning_ja = ?, updated_at = ? where id = ?",
          before.getFirst().getMeaningJa(), before.getFirst().getUpdatedAt(), id);
    }
  }

  private int asked(Long id) {
    return wordService.ownedWords().stream().filter(w -> w.getId().equals(id)).findFirst().orElseThrow()
        .getTimesAsked();
  }
}
