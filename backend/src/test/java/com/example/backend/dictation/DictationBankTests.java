package com.example.backend.dictation;

import com.example.backend.common.QuestionSetBank.QuestionSet;
import com.example.backend.dictation.DictationBank.DictationSet;
import com.example.backend.dictation.DictationBank.Sentence;
import com.example.backend.listening.ListeningQuestionBank;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.json.JsonMapper;

import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeSet;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Collectors;
import java.util.stream.IntStream;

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
  void everyLineWithDifferentSentenceCountsIsInTheTranslationTable() {
    ListeningQuestionBank listening = new ListeningQuestionBank(MAPPER);
    var groups = DictationBank.loadGroups(MAPPER);
    var needed = new TreeSet<String>();
    var listed = new TreeSet<String>();
    groups.forEach((id, lines) -> lines.keySet().forEach(line -> listed.add(id + ":" + line)));
    for (DictationSet set : new DictationBank(MAPPER, listening).all()) {
      QuestionSet q = listening.findById(set.setId()).orElseThrow();
      var en = DictationTranslations.byLine(set.sentences().stream().map(Sentence::text).toList(), q.script());
      var ja = DictationTranslations.split(q.translation());
      assertThat(ja).as(set.setId() + " の訳の行数は台本と同じにする").hasSameSizeAs(en);
      for (int line = 0; line < en.size(); line++) {
        int e = en.get(line).size();
        int j = ja.get(line).size();
        if (e < 2 || j < 2 || e == j) {
          continue;
        }
        String key = set.setId() + ":" + line;
        needed.add(key);
        List<List<Integer>> group = groups.getOrDefault(set.setId(), Map.of()).get(line);
        if (group == null) {
          continue;
        }
        assertThat(group).as(key + " は英文の文ごとに1つ").hasSize(e);
        assertThat(group.stream().flatMap(List::stream).distinct().sorted())
            .as(key + " は日本語の文をすべて、順に使う")
            .containsExactlyElementsOf(IntStream.rangeClosed(1, j).boxed().toList());
        assertThat(group.stream().flatMap(List::stream)).as(key + " の順").isSorted();
      }
    }
    assertThat(listed).as("translation-groups.json の過不足(1行の英文と日本語の文の数が合わない行を書く)")
        .containsExactlyElementsOf(needed);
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
