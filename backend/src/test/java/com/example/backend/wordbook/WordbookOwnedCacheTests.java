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
    var question = quizService.choiceQuestion(java.util.Set.of());
    int askedBefore = asked(question.wordId());

    quizService.answerChoice(new com.example.backend.wordbook.dto.ChoiceAnswerRequest(question.wordId(),
        question.answer(), 3));

    assertThat(asked(question.wordId())).isEqualTo(askedBefore + 1);
  }

  private int asked(Long id) {
    return wordService.ownedWords().stream().filter(w -> w.getId().equals(id)).findFirst().orElseThrow()
        .getTimesAsked();
  }
}
