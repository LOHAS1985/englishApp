package com.example.backend.story;

import com.example.backend.story.StoryBank.Part;
import com.example.backend.story.StoryBank.Question;
import com.example.backend.story.StoryBank.Story;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.json.JsonMapper;

import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeMap;
import java.util.regex.Pattern;

import static org.assertj.core.api.Assertions.assertThat;

/** 物語の問題集(resources/questions/stories)の形式と、理解確認の設問の偏り */
class StoryBankTests {

  private static final JsonMapper MAPPER = JsonMapper.builder().build();
  private static final Pattern JAPANESE = Pattern.compile("[\\u3040-\\u30ff\\u4e00-\\u9fff]");
  private final StoryBank bank = new StoryBank(MAPPER);

  @Test
  void storiesHaveConsecutivePartsAndWellFormedParagraphs() {
    assertThat(bank.all()).isNotEmpty();
    Set<String> titles = new HashSet<>();
    for (Story s : bank.all()) {
      assertThat(s.id()).matches("st\\d{3}");
      assertThat(titles.add(s.title())).as(s.id() + " の題名が重複").isTrue();
      assertThat(s.titleJa()).as(s.id()).matches(".*[\\u3040-\\u30ff\\u4e00-\\u9fff].*");
      assertThat(s.author()).as(s.id()).isNotBlank();
      for (int i = 0; i < s.parts().size(); i++) {
        Part p = s.parts().get(i);
        String where = s.id() + " 第" + p.no() + "話";
        // 話は 1 から連番(しおり・次の話への移動が番号で決まるため)
        assertThat(p.no()).as(where).isEqualTo(i + 1);
        // 1回に読む量の目安(1話5〜8分)
        assertThat(p.words()).as(where + " の語数").isBetween(450, 1000);
        assertThat(p.paragraphs()).as(where + " の段落数").hasSizeBetween(4, 10);
        p.paragraphs().forEach(para -> {
          assertThat(para.en()).as(where).isNotBlank().doesNotContainPattern(JAPANESE);
          assertThat(para.ja()).as(where + " の日本語訳").containsPattern(JAPANESE);
        });
      }
    }
  }

  @Test
  void everyStoryHasAKnownGenreAndEveryGenreIsUsed() {
    // 一覧はジャンルごとに分けて出すので、ジャンルが無い・未知の物語があると、どの分類にも入らない
    for (Story s : bank.all()) {
      assertThat(s.genre()).as(s.id() + " のジャンル").isIn(StoryBank.GENRES);
    }
    assertThat(bank.all().stream().map(Story::genre).distinct().toList())
        .as("物語が1つも無いジャンルがある(画面の絞り込みが空になる)")
        .containsExactlyInAnyOrderElementsOf(StoryBank.GENRES);
  }

  @Test
  void everyPartHasThreeFourChoiceQuestionsWithOneAnswer() {
    for (Story s : bank.all()) {
      for (Part p : s.parts()) {
        String where = s.id() + " 第" + p.no() + "話";
        assertThat(p.questions()).as(where).hasSize(3);
        for (Question q : p.questions()) {
          assertThat(q.question()).as(where).isNotBlank();
          assertThat(q.choices()).as(where + " " + q.question()).hasSize(4).doesNotHaveDuplicates();
          assertThat(q.answer()).as(where).isIn("A", "B", "C", "D");
          assertThat(q.explanation()).as(where + " の解説").containsPattern(JAPANESE);
        }
      }
    }
  }

  /** 正解だけが長い・詳しいと、本文を読まなくても当たる(作問の決まり)。物語ごとに、正解が単独で一番長い設問を6割までにする */
  @Test
  void theCorrectChoiceIsNotTooOftenTheLongest() {
    for (Story s : bank.all()) {
      long total = 0;
      long longest = 0;
      for (Part p : s.parts()) {
        for (Question q : p.questions()) {
          int answer = "ABCD".indexOf(q.answer());
          int max = q.choices().stream().mapToInt(String::length).max().orElse(0);
          boolean uniquelyLongest = q.choices().get(answer).length() == max
              && q.choices().stream().filter(c -> c.length() == max).count() == 1;
          total++;
          longest += uniquelyLongest ? 1 : 0;
        }
      }
      assertThat(longest * 100.0 / total).as(s.id() + " で正解が単独で一番長い設問の割合(%)").isLessThanOrEqualTo(60);
    }
  }

  /** 逆に、正解がいつも一番短い(誤答を長くしすぎた)のも手がかりになる。物語ごとに、正解が一番短い設問を6割までにする */
  @Test
  void theCorrectChoiceIsNotTooOftenTheShortest() {
    for (Story s : bank.all()) {
      long total = 0;
      long shortest = 0;
      for (Part p : s.parts()) {
        for (Question q : p.questions()) {
          int answer = "ABCD".indexOf(q.answer());
          int min = q.choices().stream().mapToInt(String::length).min().orElse(0);
          total++;
          shortest += q.choices().get(answer).length() == min ? 1 : 0;
        }
      }
      assertThat(shortest * 100.0 / total).as(s.id() + " で正解が一番短い設問の割合(%)").isLessThanOrEqualTo(60);
    }
  }

  /** 正解の記号が偏らない(全体で、どの記号も 10〜40%) */
  @Test
  void answerLettersAreSpreadOut() {
    Map<String, Integer> counts = new TreeMap<>();
    int total = 0;
    for (Story s : bank.all()) {
      for (Part p : s.parts()) {
        for (Question q : p.questions()) {
          counts.merge(q.answer(), 1, Integer::sum);
          total++;
        }
      }
    }
    for (String letter : List.of("A", "B", "C", "D")) {
      assertThat(counts.getOrDefault(letter, 0) * 100.0 / total).as("正解が " + letter + " の割合(%) " + counts)
          .isBetween(10.0, 40.0);
    }
  }
}
