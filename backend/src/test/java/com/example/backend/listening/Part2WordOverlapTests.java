package com.example.backend.listening;

import static org.assertj.core.api.Assertions.assertThat;

import com.example.backend.common.QuestionSetBank.QuestionSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.TreeSet;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;

/**
 * TOEIC Part 2 の「問いかけと同じ語を含む応答」が、誤答にだけ偏らないことを確かめる。
 * 偏ると、内容を聞かなくても「問いかけの語を繰り返さない応答」を選ぶだけで当たってしまう(2026-12-09 に見つかった。
 * 当時は正解の12%・誤答の53%が同じ語を含み、重複のない応答が1つだけの設問では88%でそれが正解だった)。
 * 本番でも、正解が問いかけの語を繰り返すことは普通にある。
 */
@SpringBootTest(properties = "app.warmup=false")
class Part2WordOverlapTests {

  private static final Set<String> STOP = Set.of(
      "the", "and", "you", "your", "was", "were", "are", "for", "has", "had", "have", "will", "would", "can", "could",
      "should", "that", "this", "with", "what", "when", "where", "who", "how", "why", "which", "from", "not", "yes",
      "our", "they", "she", "his", "her", "there", "here", "does", "did");
  private static final Pattern WORD = Pattern.compile("[a-z']+");

  @Autowired
  private ListeningQuestionBank bank;

  private static Set<String> contentWords(String text) {
    Set<String> words = new TreeSet<>();
    Matcher m = WORD.matcher(text.toLowerCase(Locale.ROOT));
    while (m.find()) {
      String w = m.group();
      if (w.length() > 2 && !STOP.contains(w)) {
        words.add(w.replaceAll("(ing|ed|es|s|ly)$", ""));
      }
    }
    return words;
  }

  private static boolean shares(String question, String choice) {
    Set<String> q = contentWords(question);
    q.retainAll(contentWords(choice));
    return !q.isEmpty();
  }

  @Test
  void 正解の応答が問いかけと同じ語を含む設問が25パーセント以上ある() {
    int total = 0;
    int withShared = 0;
    int onlyOneWithout = 0;
    int onlyOneWithoutIsAnswer = 0;
    for (QuestionSet set : bank.all()) {
      if (!ListeningQuestionBank.TOEIC_PART2.equals(set.type())) {
        continue;
      }
      for (var q : set.questions()) {
        int answer = q.answer().charAt(0) - 'A';
        List<Boolean> shared = q.choices().stream().map(c -> shares(q.question(), c)).toList();
        total++;
        if (shared.get(answer)) {
          withShared++;
        }
        List<Integer> without = java.util.stream.IntStream.range(0, shared.size()).filter(i -> !shared.get(i)).boxed().toList();
        if (without.size() == 1) {
          onlyOneWithout++;
          if (without.get(0) == answer) {
            onlyOneWithoutIsAnswer++;
          }
        }
      }
    }
    assertThat(total).isPositive();
    assertThat(withShared * 100.0 / total)
        .as("正解が問いかけと同じ語を含む割合(%)。低いと「語を繰り返さない応答」を選ぶだけで当たる。正解にも問いかけの語を使う問題を足すこと")
        .isGreaterThanOrEqualTo(25.0);
    assertThat(onlyOneWithoutIsAnswer * 100.0 / onlyOneWithout)
        .as("同じ語を含まない応答が1つだけの設問で、それが正解の割合(%)")
        .isLessThanOrEqualTo(80.0);
  }
}
