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
 * TOEIC Part 2 の1問の中で、誤答2つが似た文にならないことを確かめる。
 * 2027-01-02 に利用者が指摘した(「A trial run of the fire alarms is scheduled for tonight.」と
 * 「Testing the fire alarms is scheduled for tonight.」が同じ問題にあった)。同じ問題の中に似た誤答は作らない。
 */
@SpringBootTest(properties = "app.warmup=false")
class Part2DistinctDistractorsTests {

  private static final Set<String> STOP = Set.of(("the a an and or but of to in on at for with from by as is are was were "
      + "be been it its this that these those i you he she we they me him her us them my your his our their do does did "
      + "have has had will would can could should may might not no so if then than there here what when where who why "
      + "how which about into over after before up down out off just very too also more most some any all each one two "
      + "three get got go going yes").split(" "));
  private static final Pattern WORD = Pattern.compile("[a-z]+(?:['’][a-z]+)?");

  @Autowired
  private ListeningQuestionBank bank;

  private static List<String> words(String text) {
    List<String> words = new ArrayList<>();
    Matcher m = WORD.matcher(text.toLowerCase(Locale.ROOT));
    while (m.find()) {
      words.add(m.group());
    }
    return words;
  }

  private static String stem(String word) {
    String w = word.replaceAll("['’](s|re|ve|ll|d|m)$", "");
    return w.length() > 4 ? w.replaceAll("(ing|ed|es|s)$", "") : w;
  }

  private static Set<String> contentWords(String text) {
    Set<String> content = new TreeSet<>();
    for (String w : words(text)) {
      if (w.length() >= 2 && !STOP.contains(w)) {
        content.add(stem(w));
      }
    }
    return content;
  }

  /** 2つの文に共通して続く語の最大の数 */
  private static int longestRun(List<String> a, List<String> b) {
    int best = 0;
    for (int i = 0; i < a.size(); i++) {
      for (int j = 0; j < b.size(); j++) {
        int k = 0;
        while (i + k < a.size() && j + k < b.size() && a.get(i + k).equals(b.get(j + k))) {
          k++;
        }
        best = Math.max(best, k);
      }
    }
    return best;
  }

  static boolean alike(String first, String second) {
    List<String> a = words(first);
    List<String> b = words(second);
    boolean sameOpening = a.stream().limit(2).map(Part2DistinctDistractorsTests::stem).toList()
        .equals(b.stream().limit(2).map(Part2DistinctDistractorsTests::stem).toList());
    Set<String> x = contentWords(first);
    Set<String> y = contentWords(second);
    int smaller = Math.min(x.size(), y.size());
    x.retainAll(y);
    boolean sameContent = x.size() >= 2 && x.size() * 2 >= smaller;
    return sameOpening || sameContent || longestRun(a, b) >= 4;
  }

  @Test
  void 同じ問題の誤答2つは似た文にしない() {
    assertThat(alike("Testing the fire alarms is scheduled for tonight.",
        "A trial run of the fire alarms is scheduled for tonight.")).isTrue();
    List<String> found = new ArrayList<>();
    for (QuestionSet set : bank.all()) {
      if (!ListeningQuestionBank.TOEIC_PART2.equals(set.type())) {
        continue;
      }
      for (var q : set.questions()) {
        List<String> wrong = new ArrayList<>(q.choices());
        wrong.remove(q.answer().charAt(0) - 'A');
        if (alike(wrong.get(0), wrong.get(1))) {
          found.add(set.id() + ": " + wrong.get(0) + " / " + wrong.get(1));
        }
      }
    }
    assertThat(found).isEmpty();
  }
}
