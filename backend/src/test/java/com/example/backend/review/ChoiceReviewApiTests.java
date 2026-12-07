package com.example.backend.review;

import com.example.backend.grammar.GrammarQuestionBank;
import com.example.backend.vocab.VocabQuestionBank;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;
import org.springframework.test.web.servlet.MockMvc;

import java.util.List;

import static org.mockito.Mockito.doReturn;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * 文法・語彙の復習の出題。問題集から外した問題の復習が残っていても、それを飛ばして出せる問題を返す
 * (出せない ID で 500 エラーにしない)。読解・リスニングは ReadingPracticeApiTests・ListeningApiTests で同じことを確かめている
 */
@SpringBootTest(properties = "app.warmup=false")
@AutoConfigureMockMvc
class ChoiceReviewApiTests {

  @Autowired
  private MockMvc mvc;
  @Autowired
  private GrammarQuestionBank grammar;
  @Autowired
  private VocabQuestionBank vocab;
  /** 復習日の判定だけ差し替える(共有のデータベースに、ほかのテストの復習が残っていても結果を決められるように) */
  @MockitoSpyBean
  private ReviewService reviewService;

  @Test
  void vocabReviewSkipsQuestionsRemovedFromTheBank() throws Exception {
    String a = vocab.all().get(0).id();
    String b = vocab.all().get(1).id();
    // 復習日の古い順。問題集から外した問題(removed-v1)は飛ばす
    doReturn(List.of("removed-v1", a, b)).when(reviewService).dueIds("vocab");

    mvc.perform(get("/api/vocab/question"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.id").value(a));
    // 表示中の問題は除く(同じ問題が続けて出ないように)
    mvc.perform(get("/api/vocab/question").param("exclude", a))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.id").value(b));
  }

  @Test
  void grammarReviewSkipsQuestionsRemovedFromTheBank() throws Exception {
    String a = grammar.all().get(0).id();
    String b = grammar.all().get(1).id();
    doReturn(List.of("removed-g1", a, b)).when(reviewService).dueIds("grammar");

    mvc.perform(get("/api/grammar/question"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.id").value(a));
    mvc.perform(get("/api/grammar/question").param("exclude", a))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.id").value(b));
  }

  @Test
  void onlyRemovedQuestionsDueIsTreatedAsNothingToReview() throws Exception {
    doReturn(List.of("removed-v1", "removed-v2")).when(reviewService).dueIds("vocab");
    doReturn(List.of()).when(reviewService).dueIds("grammar");

    for (String path : List.of("/api/vocab/question", "/api/grammar/question")) {
      mvc.perform(get(path))
          .andExpect(status().isBadRequest())
          .andExpect(jsonPath("$.error").value("今日の復習はすべて終わりました"));
    }
  }
}
