package com.example.backend.dictation;

import com.example.backend.dictation.DictationBank.DictationSet;
import com.example.backend.listening.ListeningQuestionBank;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.json.JsonMapper;

import java.util.List;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;

/** 採点しない語(人名・会社名・地名)の判定と、それを除いた採点 */
class DictationNamesTests {

  @Test
  void namesInTheMiddleOfASentenceAreExcluded() {
    List<String> names = DictationNames.of(List.of("Hi, Daniel.", "I'm meeting Ms. Park at Riverside Station on Friday.",
        "Tom's flight leaves at nine."));
    // 文頭の Daniel(人名の一覧にある)、Ms. のあとの Park、地名、所有の Tom's は除く。曜日・Ms・I'm は採点する
    assertThat(names).contains("daniel", "park", "riverside", "station", "tom")
        .doesNotContain("friday", "ms", "i'm", "hi");
  }

  @Test
  void ordinaryWordsAtTheStartOfASentenceAreNotExcluded() {
    List<String> names = DictationNames.of(List.of("The meeting starts soon.", "We should book a room.",
        "Please call Greenfield Logistics.", "Logistics is a hard field."));
    // 文頭の語は、人名の一覧にあるか、同じセットの別の文で固有名詞と分かった語だけ(Logistics は2つ目の文で分かる)
    assertThat(names).contains("greenfield", "logistics").doesNotContain("the", "we", "please");
  }

  @Test
  void acronymsLanguagesAndMonthsAreStillGraded() {
    List<String> names = DictationNames.of(List.of("Call the IT desk in March, and ask for Room B in English."));
    assertThat(names).containsExactly("room");
  }

  @Test
  void numbersLettersAbbreviationsAddressesAndFillersAreNotGraded() {
    Set<String> none = Set.of();
    // 数は、数字でも数を表す語でも採点しない。a と I は語なので採点する
    assertThat(DictationGrader.grade("Meet me at 3:30 in Room B.", "meet me at in room", none).totalWords()).isEqualTo(5);
    assertThat(DictationGrader.grade("Meet me at three thirty.", "meet me at", none).totalWords()).isEqualTo(3);
    assertThat(DictationGrader.grade("It costs $1,000 a month.", "it costs a month", none).allCorrect()).isTrue();
    assertThat(DictationGrader.grade("I spell it B-O-B.", "i spell it", none).totalWords()).isEqualTo(3);
    assertThat(DictationGrader.grade("It starts at 10 A.M. sharp.", "it starts at sharp", none).totalWords()).isEqualTo(4);
    assertThat(DictationGrader.grade("Oh, hmm. I see.", "i see", none).totalWords()).isEqualTo(2);
    // 大文字の略語とアドレスは、セットの names になる。it・us などの語は、大文字でも名前にしない
    List<String> names = DictationNames.of(List.of("Call the HR desk and the IT desk.", "Write to info@abc.com.",
        "Do you want it? The US team will do it."));
    assertThat(names).contains("hr", "info", "abc.com").doesNotContain("it", "us", "the");
  }

  @Test
  void excludedWordsDoNotCountForOrAgainstTheScore() {
    Set<String> names = Set.of("daniel");
    // つづりを間違えても、英文の語の数から外れているので正答になる。書き取った文の名前も数えない
    assertThat(DictationGrader.grade("Hi, Daniel.", "hi", names).allCorrect()).isTrue();
    assertThat(DictationGrader.grade("Hi, Daniel.", "hi daniel", names)).isEqualTo(new DictationGrader.Score(1, 1));
    assertThat(DictationGrader.grade("Daniel's car is here.", "car is here", names).totalWords()).isEqualTo(3);
    assertThat(DictationGrader.grade("Hi, Daniel.", "hello", names).correctWords()).isZero();
  }

  @Test
  void everySetHasItsNamesAndTheyLookLikeNames() {
    ListeningQuestionBank listening = new ListeningQuestionBank(JsonMapper.builder().build());
    List<DictationSet> all = new DictationBank(JsonMapper.builder().build(), listening).all();
    long withNames = all.stream().filter(s -> !s.names().isEmpty()).count();
    assertThat(withNames).isGreaterThan(100);
    java.util.Map<String, Long> freq = all.stream().flatMap(s -> s.names().stream())
        .collect(java.util.stream.Collectors.groupingBy(w -> w, java.util.stream.Collectors.counting()));
    System.out.println("FREQ " + freq.entrySet().stream().sorted(java.util.Map.Entry.<String, Long>comparingByValue().reversed()).limit(150).toList());
    assertThat(freq.keySet()).doesNotContain("the", "we", "i", "it", "friday", "saturdays", "march", "english");
  }
}
