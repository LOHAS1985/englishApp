package com.example.backend.dictation;

import com.example.backend.common.QuestionSetBank.QuestionSet;
import com.example.backend.dictation.DictationBank.DictationSet;
import com.example.backend.dictation.DictationBank.Sentence;
import com.example.backend.listening.ListeningQuestionBank;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.json.JsonMapper;

import java.util.Arrays;
import java.util.List;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * ディクテーションの区間(questions/dictation/timings.json)の形式チェック。
 * 台本を直したのに区間を作り直していないと、文が台本と合わなくなるので CI で検出する
 * (作り直すには scripts/audio/pregenerate.py --ids と scripts/audio/dictation_timings.py --ids)。
 */
class DictationBankTests {

  private static final JsonMapper MAPPER = JsonMapper.builder().build();
  private static final Set<String> TYPES = Set.of("toeic-part3", "toeic-part4", "eiken-part1", "eiken-part2",
      "eiken-part3");
  /** generate_tts.py・dictation_timings.py と同じ、行頭の話者名 */
  private static final Pattern LABEL = Pattern
      .compile("^\\s*(?:\\[|\\()?\\s*([A-Za-z][A-Za-z0-9_\\- ]{0,50})\\s*(?:\\]|\\))?\\s*[:\\-—]\\s*(.*)$");

  static String readAloud(String script) {
    return Arrays.stream(script.split("\n"))
        .map(String::strip)
        .filter(l -> !l.isEmpty())
        .map(l -> {
          Matcher m = LABEL.matcher(l);
          return (m.matches() ? m.group(2) : l).strip();
        })
        .collect(Collectors.joining(" "));
  }

  @Test
  void sentencesMatchTheScriptAndTimesAreOrdered() {
    ListeningQuestionBank listening = new ListeningQuestionBank(MAPPER);
    List<DictationSet> all = new DictationBank(MAPPER, listening).all();
    assertThat(all).hasSizeGreaterThanOrEqualTo(500);
    for (DictationSet set : all) {
      QuestionSet q = listening.findById(set.setId()).orElseThrow();
      assertThat(TYPES).as(set.setId() + " の形式").contains(set.type());
      String joined = set.sentences().stream().map(Sentence::text).collect(Collectors.joining(" "));
      assertThat(joined).as(set.setId() + " の文が台本と合わない(区間を作り直す)").isEqualTo(readAloud(q.script()));
      double prevEnd = 0;
      for (Sentence s : set.sentences()) {
        assertThat(s.text()).as(set.setId()).isNotBlank();
        assertThat(s.ja()).as(set.setId() + " の文の日本語訳").isNotBlank();
        assertThat(s.start()).as(set.setId() + " の開始").isGreaterThanOrEqualTo(prevEnd - 0.2);
        assertThat(s.end() - s.start()).as(set.setId() + " の区間の長さ").isBetween(0.3, 30.0);
        prevEnd = s.end();
      }
    }
  }

  @Test
  void everyTimingBelongsToAListeningSet() throws Exception {
    ListeningQuestionBank listening = new ListeningQuestionBank(MAPPER);
    var in = getClass().getClassLoader().getResourceAsStream(DictationBank.LOCATION);
    var ids = MAPPER.readTree(in).propertyNames();
    for (String id : ids) {
      assertThat(listening.findById(id)).as(id + " はリスニング問題集にない").isPresent();
    }
  }
}
