package com.example.backend.wordbook;

import com.example.backend.config.CurrentUserProvider;
import com.example.backend.wordbook.dto.FillAnswerRequest;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;

import static org.assertj.core.api.Assertions.assertThat;

/** 穴埋めは、同梱語の例文に書いた別解(区別できない類義語)も正解にする */
@SpringBootTest(properties = "app.warmup=false")
class WordbookAcceptedAnswerTests {

  @Autowired
  private WordbookQuizService quiz;
  @Autowired
  private WordbookWordRepository words;
  @Autowired
  private CurrentUserProvider currentUserProvider;

  /** hamper(w0202)の例文 "Heavy snow hampered rescue efforts ..." は hindered でも文が通る */
  private WordbookWord hamper() {
    return words.findByUserIdOrderByIdAsc(currentUserProvider.getCurrentUserId()).stream()
        .filter(w -> "w0202".equals(w.getBundledId())).findFirst().orElseThrow();
  }

  @Test
  void theAcceptedSynonymIsCorrect() {
    assertThat(quiz.answerFill(new FillAnswerRequest(hamper().getId(), "Hindered", 5)).correct()).isTrue();
  }

  @Test
  void theAnswerItselfIsStillCorrectAndOtherWordsAreNot() {
    Long id = hamper().getId();
    assertThat(quiz.answerFill(new FillAnswerRequest(id, "hampered", 5)).correct()).isTrue();
    assertThat(quiz.answerFill(new FillAnswerRequest(id, "hastened", 5)).correct()).isFalse();
    assertThat(quiz.answerFill(new FillAnswerRequest(id, "", 5)).correct()).isFalse();
  }
}
