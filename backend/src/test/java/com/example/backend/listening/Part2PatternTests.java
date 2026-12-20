package com.example.backend.listening;

import static org.assertj.core.api.Assertions.assertThat;

import com.example.backend.common.QuestionSetBank.QuestionSet;
import java.util.ArrayList;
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
 * TOEIC Part 2 で、内容を聞かずに「法則」だけで当てられないことを確かめる(2026-12-20 に追加)。
 * 当時は、問いかけと同じ語・似た音の語を含む応答と、疑問詞の質問への Yes/No を消すだけで 58% 当たり
 * (偶然は 33%)、When の質問で時を含む応答は 63% が正解、「まだ決まっていない」などの遠回しな応答は 90% が正解だった。
 * 正解・誤答の型を書き分けて直した(docs/question-authoring.md の「TOEIC Part 2」)。
 */
@SpringBootTest(properties = "app.warmup=false")
class Part2PatternTests {

  private static final Set<String> STOP = Set.of(
      "the", "and", "you", "your", "was", "were", "are", "for", "has", "had", "have", "will", "would", "can", "could",
      "should", "that", "this", "with", "what", "when", "where", "who", "how", "why", "which", "from", "not", "yes",
      "our", "they", "she", "his", "her", "there", "here", "does", "did");
  private static final Pattern WORD = Pattern.compile("[a-z']+");
  private static final Pattern LETTERS = Pattern.compile("[a-z]+");
  private static final Pattern WH = Pattern.compile(
      "^(when|where|who|who's|whose|why|how|which|what|what's|where's)\\b");
  private static final Pattern REQUEST = Pattern.compile(
      "^(why don't|why not|would you like|could you|can you|would you mind|shall|let's)");
  private static final Pattern YES_NO = Pattern.compile("^(yes|no|yeah|sure|of course|certainly)\\b");
  private static final Pattern INDIRECT = Pattern.compile(
      "(not sure|don't know|no idea|haven't decided|hasn't been|haven't been|not been decided|let me check|let me ask"
          + "|you should ask|you'd better ask|ask (mr|ms|the|him|her)|check with|it depends|depends on|\\?$)");
  private static final Pattern TIME = Pattern.compile(
      "\\b(\\d{1,2}(:\\d\\d)?\\s*(a\\.?m|p\\.?m)|o'clock|noon|midnight|morning|afternoon|evening|tonight|tomorrow"
          + "|yesterday|today|week|month|year|weekend|monday|tuesday|wednesday|thursday|friday|saturday|sunday"
          + "|january|february|march|april|june|july|august|september|october|november|december|minutes?|hours?"
          + "|days?|ago|until|soon|later|at (one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)"
          + "|quarter)\\b");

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

  private static Set<String> longWords(String text) {
    Set<String> words = new TreeSet<>();
    Matcher m = LETTERS.matcher(text.toLowerCase(Locale.ROOT));
    while (m.find()) {
      String w = m.group();
      if (w.length() >= 4 && !STOP.contains(w)) {
        words.add(w);
      }
    }
    return words;
  }

  private static int distance(String a, String b) {
    int[] prev = new int[b.length() + 1];
    for (int j = 0; j <= b.length(); j++) {
      prev[j] = j;
    }
    for (int i = 1; i <= a.length(); i++) {
      int[] cur = new int[b.length() + 1];
      cur[0] = i;
      for (int j = 1; j <= b.length(); j++) {
        int sub = prev[j - 1] + (a.charAt(i - 1) == b.charAt(j - 1) ? 0 : 1);
        cur[j] = Math.min(Math.min(prev[j] + 1, cur[j - 1] + 1), sub);
      }
      prev = cur;
    }
    return prev[b.length()];
  }

  /** 似た音の別の語(一方が他方を含む、または先頭2文字が同じで綴りが2文字以内の違い)。 */
  static boolean similar(String a, String b) {
    if (a.equals(b)) {
      return false;
    }
    if (a.contains(b) || b.contains(a)) {
      return true;
    }
    return a.length() >= 2 && b.length() >= 2 && a.substring(0, 2).equals(b.substring(0, 2))
        && Math.abs(a.length() - b.length()) <= 2 && Math.max(a.length(), b.length()) >= 5 && distance(a, b) <= 2;
  }

  /** 問いかけと同じ語(語形違いを含む)か、似た音の語を含む応答(本番のひっかけによく使われる形)。 */
  static boolean wordOrSoundTrap(String question, String choice) {
    Set<String> shared = contentWords(question);
    shared.retainAll(contentWords(choice));
    if (!shared.isEmpty()) {
      return true;
    }
    for (String c : longWords(choice)) {
      for (String q : longWords(question)) {
        if (similar(c, q)) {
          return true;
        }
      }
    }
    return false;
  }

  private static boolean isWh(String question) {
    String q = question.toLowerCase(Locale.ROOT).strip();
    return WH.matcher(q).find() && !REQUEST.matcher(q).find();
  }

  private record Item(String question, List<String> choices, int answer) {}

  private List<Item> items() {
    List<Item> out = new ArrayList<>();
    for (QuestionSet set : bank.all()) {
      if (!ListeningQuestionBank.TOEIC_PART2.equals(set.type())) {
        continue;
      }
      for (var q : set.questions()) {
        out.add(new Item(q.question(), q.choices(), q.answer().charAt(0) - 'A'));
      }
    }
    assertThat(out).isNotEmpty();
    return out;
  }

  @Test
  void 同じ語と似た音の応答を消すだけでは当たらない() {
    double expected = 0;
    int single = 0;
    int singleHit = 0;
    int bothTraps = 0;
    List<Item> items = items();
    for (Item it : items) {
      List<Integer> rest = new ArrayList<>();
      int traps = 0;
      for (int i = 0; i < it.choices().size(); i++) {
        String c = it.choices().get(i);
        boolean trap = wordOrSoundTrap(it.question(), c);
        if (trap && i != it.answer()) {
          traps++;
        }
        boolean yesNoToWh = isWh(it.question()) && YES_NO.matcher(c.toLowerCase(Locale.ROOT).strip()).find();
        if (!trap && !yesNoToWh) {
          rest.add(i);
        }
      }
      if (rest.isEmpty()) {
        for (int i = 0; i < it.choices().size(); i++) {
          rest.add(i);
        }
      }
      if (rest.contains(it.answer())) {
        expected += 1.0 / rest.size();
      }
      if (rest.size() == 1) {
        single++;
        if (rest.get(0) == it.answer()) {
          singleHit++;
        }
      }
      if (traps == it.choices().size() - 1) {
        bothTraps++;
      }
    }
    int n = items.size();
    assertThat(expected * 100 / n)
        .as("同じ語・似た音の応答と、疑問詞の質問への Yes/No を消してから当てずっぽうで選んだときの正答率(%)。偶然は33%")
        .isLessThanOrEqualTo(45.0);
    assertThat(single == 0 ? 0 : singleHit * 100.0 / single)
        .as("上の消し方で1つに絞れた設問で、それが正解の割合(%)")
        .isLessThanOrEqualTo(60.0);
    assertThat(bothTraps * 100.0 / n)
        .as("誤答2つとも同じ語・似た音のひっかけの設問の割合(%)。誤答は時制のずれ・別の疑問詞への答えなどと混ぜる")
        .isLessThanOrEqualTo(25.0);
  }

  @Test
  void When_の質問で時を含む応答が正解とは限らない() {
    int when = 0;
    int whenWithTimeDistractor = 0;
    int timeChoices = 0;
    int timeCorrect = 0;
    for (Item it : items()) {
      if (!it.question().toLowerCase(Locale.ROOT).startsWith("when")) {
        continue;
      }
      when++;
      boolean distractor = false;
      for (int i = 0; i < it.choices().size(); i++) {
        if (TIME.matcher(it.choices().get(i).toLowerCase(Locale.ROOT)).find()) {
          timeChoices++;
          if (i == it.answer()) {
            timeCorrect++;
          } else {
            distractor = true;
          }
        }
      }
      if (distractor) {
        whenWithTimeDistractor++;
      }
    }
    assertThat(when).isPositive();
    assertThat(whenWithTimeDistractor * 100.0 / when)
        .as("When の質問で、時を含む誤答(時制のずれ・期間など)がある設問の割合(%)")
        .isGreaterThanOrEqualTo(40.0);
    assertThat(timeCorrect * 100.0 / timeChoices)
        .as("When の質問で、時を含む応答が正解の割合(%)")
        .isLessThanOrEqualTo(70.0);
  }

  @Test
  void 遠回しな応答が正解とは限らない() {
    int indirect = 0;
    int indirectCorrect = 0;
    for (Item it : items()) {
      for (int i = 0; i < it.choices().size(); i++) {
        if (INDIRECT.matcher(it.choices().get(i).toLowerCase(Locale.ROOT).strip()).find()) {
          indirect++;
          if (i == it.answer()) {
            indirectCorrect++;
          }
        }
      }
    }
    assertThat(indirect).isPositive();
    assertThat(indirectCorrect * 100.0 / indirect)
        .as("「分からない」「〜に聞いて」「まだ決まっていない」、質問で返す、などの応答が正解の割合(%)。誤答にも遠回しに見えて噛み合わない応答を入れる")
        .isLessThanOrEqualTo(75.0);
  }
}
