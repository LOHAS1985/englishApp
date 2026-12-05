package com.example.backend.mock;

import com.example.backend.grammar.GrammarQuestionBank;
import com.example.backend.listening.ListeningQuestionBank;
import com.example.backend.mock.dto.MockExamView;
import com.example.backend.mock.dto.MockExamView.Item;
import com.example.backend.mock.dto.MockExamView.Section;
import com.example.backend.reading.ReadingQuestionBank;
import com.example.backend.vocab.VocabQuestionBank;
import com.example.backend.writing.WritingPromptBank;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.json.JsonMapper;

import java.util.List;
import java.util.Random;
import java.util.Set;
import java.util.stream.Collectors;

import static org.assertj.core.api.Assertions.assertThat;

/** 実際の問題集から模試を組むときの区切りごとの問題数と、音声の形式の扱いを確かめる */
class MockExamGenerationTests {

  private static final JsonMapper MAPPER = JsonMapper.builder().build();

  private final MockExamService service = new MockExamService(
      new ListeningQuestionBank(MAPPER), new ReadingQuestionBank(MAPPER), new GrammarQuestionBank(MAPPER),
      new VocabQuestionBank(MAPPER), new WritingPromptBank(MAPPER),
      null, null, null, null, null, null, null, null, null);

  private MockExamView generated() {
    return service.generate(new Random(20261108));
  }

  private static int questionsIn(List<Item> items) {
    return items.stream().mapToInt(i -> i.questions().size()).sum();
  }

  @Test
  void sectionsKeepTheOfficialTimeLimits() {
    MockExamView view = generated();
    assertThat(view.sections()).extracting(Section::skill).containsExactly("listening", "reading");
    assertThat(view.sections()).extracting(Section::minutes).containsExactly(45, 75);
  }

  @Test
  void listeningHasPart1To4WithTheRightQuestionCounts() {
    List<Item> listening = generated().sections().get(0).items();
    assertThat(questionsIn(listening)).isEqualTo(100);
    assertThat(listening.stream().filter(i -> i.type().equals("toeic-part1")).mapToInt(i -> i.questions().size()).sum())
        .isEqualTo(6);
    assertThat(listening.stream().filter(i -> i.type().equals("toeic-part2")).mapToInt(i -> i.questions().size()).sum())
        .isEqualTo(25);
    assertThat(listening.stream().filter(i -> i.type().equals("toeic-part3")).mapToInt(i -> i.questions().size()).sum())
        .isEqualTo(39);
    assertThat(listening.stream().filter(i -> i.type().equals("toeic-part4")).mapToInt(i -> i.questions().size()).sum())
        .isEqualTo(30);
  }

  @Test
  void part1ComesFirstWithItsPhotoAndNoChoiceText() {
    List<Item> listening = generated().sections().get(0).items();
    List<Item> part1 = listening.stream().filter(i -> i.type().equals("toeic-part1")).toList();
    assertThat(listening.subList(0, part1.size())).isEqualTo(part1);
    assertThat(part1).allSatisfy(i -> {
      assertThat(i.image()).isNotNull();
      assertThat(i.questions()).allSatisfy(q -> assertThat(q.choices()).allMatch(String::isEmpty));
    });
  }

  @Test
  void readingHasPart5To7WithTheRightQuestionCounts() {
    List<Item> reading = generated().sections().get(1).items();
    assertThat(questionsIn(reading)).isEqualTo(100);
    assertThat(reading.stream().filter(i -> i.type().equals("toeic-part5")).count()).isEqualTo(30);
    assertThat(reading.stream().filter(i -> i.type().equals("toeic-part6")).mapToInt(i -> i.questions().size()).sum())
        .isEqualTo(16);
    assertThat(reading.stream().filter(i -> i.type().equals("toeic-part7")).mapToInt(i -> i.questions().size()).sum())
        .isEqualTo(54);
  }

  @Test
  void listeningHidesTitlesAndPart2ChoicesAreAudioOnly() {
    List<Item> listening = generated().sections().get(0).items();
    assertThat(listening).allSatisfy(i -> {
      assertThat(i.title()).isNull();
      assertThat(i.passage()).isNull();
    });
    List<Item> part2 = listening.stream().filter(i -> i.type().equals("toeic-part2")).toList();
    assertThat(part2).allSatisfy(i -> i.questions().forEach(q -> {
      assertThat(q.question()).isEmpty();
      assertThat(q.choices()).allMatch(String::isEmpty);
    }));
  }

  @Test
  void eachItemAppearsOnlyOnce() {
    MockExamView view = generated();
    Set<String> ids = view.sections().stream()
        .flatMap(s -> s.items().stream())
        .map(Item::id)
        .collect(Collectors.toSet());
    int total = view.sections().stream().mapToInt(s -> s.items().size()).sum();
    assertThat(ids).hasSize(total);
  }

  // --- 英検準1級の一次試験 ---

  private MockExamView eiken() {
    return service.generateEiken(new Random(20261130));
  }

  private static int count(List<Item> items, String type) {
    return items.stream().filter(i -> i.type().equals(type)).mapToInt(i -> i.questions().size()).sum();
  }

  @Test
  void eikenMockIsWritingBookletFirstThenListeningWithTheOfficialTimes() {
    MockExamView view = eiken();
    assertThat(view.exam()).isEqualTo("eiken");
    assertThat(view.sections()).extracting(Section::skill).containsExactly("reading", "listening");
    assertThat(view.sections()).extracting(Section::minutes).containsExactly(90, 30);
  }

  @Test
  void eikenBookletHasVocabClozeLongPassagesAndTwoWritingTasks() {
    List<Item> reading = eiken().sections().get(0).items();
    assertThat(count(reading, "vocab")).isEqualTo(18);
    assertThat(count(reading, "eiken-cloze")).isEqualTo(6);
    assertThat(count(reading, "eiken-long")).isEqualTo(7);
    List<Item> writing = reading.stream().filter(i -> i.feature().equals("writing")).toList();
    assertThat(writing).extracting(Item::type).containsExactlyInAnyOrder("eiken-summary", "eiken-opinion");
    // 要約は記事を渡し、意見論述は題とポイントを渡す。答えは選択肢の無い1問
    assertThat(writing).allSatisfy(i -> {
      assertThat(i.title()).isNotBlank();
      assertThat(i.situation()).contains("Suggested length");
      assertThat(i.questions()).hasSize(1);
      assertThat(i.questions().get(0).choices()).isEmpty();
    });
    assertThat(writing.stream().filter(i -> i.type().equals("eiken-summary")).findFirst().orElseThrow().passage())
        .isNotBlank();
    assertThat(writing.stream().filter(i -> i.type().equals("eiken-opinion")).findFirst().orElseThrow().situation())
        .contains("POINTS:");
    // ライティングは筆記の最後(語彙・長文の後)に並ぶ
    assertThat(reading.subList(reading.size() - 2, reading.size())).allMatch(i -> i.feature().equals("writing"));
  }

  @Test
  void eikenListeningHasPart1To3WithTheRightQuestionCounts() {
    List<Item> listening = eiken().sections().get(1).items();
    assertThat(count(listening, "eiken-part1")).isEqualTo(12);
    assertThat(count(listening, "eiken-part2")).isEqualTo(12);
    assertThat(count(listening, "eiken-part3")).isEqualTo(5);
    // 台本は出さない(音声で聞く)。英検の設問・選択肢は画面に出す
    assertThat(listening).allSatisfy(i -> {
      assertThat(i.passage()).isNull();
      assertThat(i.questions()).allSatisfy(q -> assertThat(q.choices()).allMatch(c -> !c.isEmpty()));
    });
  }

  @Test
  void eikenMockNeverRepeatsAnItemAndNeverIncludesAnswers() {
    MockExamView view = eiken();
    List<Item> all = view.sections().stream().flatMap(s -> s.items().stream()).toList();
    assertThat(all.stream().map(i -> i.feature() + ":" + i.id()).collect(Collectors.toSet())).hasSize(all.size());
  }
}
