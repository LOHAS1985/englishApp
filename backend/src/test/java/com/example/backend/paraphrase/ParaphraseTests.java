package com.example.backend.paraphrase;

import com.example.backend.paraphrase.ParaphraseBank.Choice;
import com.example.backend.paraphrase.ParaphraseBank.Question;
import com.example.backend.stats.StudyLogRepository;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.json.JsonMapper;

import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeMap;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** 言い換えの問題の形式チェックと、解答の記録 */
@SpringBootTest
@AutoConfigureMockMvc
class ParaphraseTests {

  @Autowired
  private MockMvc mvc;
  @Autowired
  private ParaphraseBank bank;
  @Autowired
  private StudyLogRepository studyLogs;

  private static String body(String id, String answer, String requestId) {
    return "{\"questionId\":\"" + id + "\",\"answer\":\"" + answer + "\",\"durationSeconds\":12,\"clientRequestId\":\""
        + requestId + "\"}";
  }

  @Test
  void everyQuestionIsWellFormed() {
    List<Question> all = new ParaphraseBank(JsonMapper.builder().build()).all();
    assertThat(all).hasSizeGreaterThanOrEqualTo(50);
    Set<String> ids = new HashSet<>();
    Set<String> sentences = new HashSet<>();
    Map<String, Integer> answers = new TreeMap<>();
    int longest = 0;
    for (Question q : all) {
      assertThat(ids.add(q.id())).as(q.id() + " の重複").isTrue();
      assertThat(sentences.add(q.sentence())).as(q.id() + " の英文が重複").isTrue();
      assertThat(q.id()).matches("pp\\d{3}");
      assertThat(q.kind()).as(q.id()).isIn(ParaphraseBank.KIND_WORD, ParaphraseBank.KIND_SENTENCE);
      assertThat(q.difficulty()).as(q.id() + " の難易度").isBetween(1, 5);
      assertThat(q.sentence()).as(q.id()).isNotBlank();
      if (q.kind().equals(ParaphraseBank.KIND_WORD)) {
        assertThat(q.target()).as(q.id() + " の下線の語句").isNotBlank();
        assertThat(q.sentence().split(java.util.regex.Pattern.quote(q.target()), -1)).as(q.id() + " の語句は英文に1回だけ")
            .hasSize(2);
      } else {
        assertThat(q.target()).as(q.id() + " 文の言い換えに下線の語句は無い").isNull();
      }
      assertThat(q.choices()).as(q.id() + " の選択肢").hasSize(4);
      List<String> labels = q.choices().stream().map(Choice::label).toList();
      assertThat(labels).as(q.id()).containsExactly("A", "B", "C", "D");
      List<String> texts = q.choices().stream().map(c -> c.text().strip().toLowerCase()).toList();
      assertThat(new HashSet<>(texts)).as(q.id() + " の選択肢が重複").hasSize(4);
      assertThat(q.answer()).as(q.id()).isIn("A", "B", "C", "D");
      assertThat(q.explanation()).as(q.id()).isNotBlank();
      assertThat(q.translation()).as(q.id()).isNotBlank();
      answers.merge(q.answer(), 1, Integer::sum);
      int max = q.choices().stream().mapToInt(c -> c.text().length()).max().orElse(0);
      Choice correct = q.choices().get("ABCD".indexOf(q.answer()));
      if (correct.text().length() == max && q.choices().stream().filter(c -> c.text().length() == max).count() == 1) {
        longest++;
      }
    }
    // 正解記号が偏らない(4択で25%が目安。20%〜30%に収める)
    for (String letter : List.of("A", "B", "C", "D")) {
      double rate = answers.getOrDefault(letter, 0) * 100.0 / all.size();
      assertThat(rate).as("正解が " + letter + " の割合(%)").isBetween(15.0, 35.0);
    }
    // 正解だけが長いと、意味を考えなくても当たる(偶然は25%。40%を超えさせない)
    assertThat(longest * 100.0 / all.size()).as("正解が一番長い設問の割合(%)").isLessThanOrEqualTo(40.0);
  }

  @Test
  void gradesAndRecordsOnce() throws Exception {
    Question q = bank.all().get(0);
    String wrong = q.answer().equals("A") ? "B" : "A";
    long before = studyLogs.count();
    mvc.perform(post("/api/paraphrase/answer").contentType(MediaType.APPLICATION_JSON)
        .content(body(q.id(), q.answer(), "para-req-1")))
        .andExpect(status().isOk()).andExpect(jsonPath("$.correct").value(true));
    // 再送では記録を増やさない
    mvc.perform(post("/api/paraphrase/answer").contentType(MediaType.APPLICATION_JSON)
        .content(body(q.id(), q.answer(), "para-req-1")))
        .andExpect(status().isOk());
    assertThat(studyLogs.count()).isEqualTo(before + 1);
    mvc.perform(post("/api/paraphrase/answer").contentType(MediaType.APPLICATION_JSON)
        .content(body(q.id(), wrong, "para-req-2")))
        .andExpect(status().isOk()).andExpect(jsonPath("$.correct").value(false));
  }

  @Test
  void rejectsUnknownQuestionAndBadLetter() throws Exception {
    mvc.perform(post("/api/paraphrase/answer").contentType(MediaType.APPLICATION_JSON)
        .content(body("pp999", "A", "para-req-3")))
        .andExpect(status().isNotFound());
    mvc.perform(post("/api/paraphrase/answer").contentType(MediaType.APPLICATION_JSON)
        .content(body(bank.all().get(0).id(), "E", "para-req-4")))
        .andExpect(status().isBadRequest());
  }
}
