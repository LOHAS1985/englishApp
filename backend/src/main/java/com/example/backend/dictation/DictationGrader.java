package com.example.backend.dictation;

import java.util.ArrayList;
import java.util.Collection;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

/**
 * ディクテーションの採点。英文と書き取った文を語に分け、順番を保って一致する語の数(最長共通部分列)を数える。
 * 大文字・小文字、句読点、数字の書き方(twelve と 12)は区別しない。
 * 空欄で答えた文字列(語を | でつないだもの)は、空欄の位置ごとに比べる。
 * 画面の features/dictation/dictationGrade.ts と同じ規則にする(画面で採点して表示し、サーバーは記録のために採点し直す)。
 */
public final class DictationGrader {

  private DictationGrader() {
  }

  /** 一致した語の数と、英文の語の数 */
  public record Score(int correctWords, int totalWords) {
    public boolean allCorrect() {
      return totalWords > 0 && correctWords == totalWords;
    }
  }

  private static final Map<String, String> NUMBERS = Map.ofEntries(
      Map.entry("zero", "0"), Map.entry("one", "1"), Map.entry("two", "2"), Map.entry("three", "3"),
      Map.entry("four", "4"), Map.entry("five", "5"), Map.entry("six", "6"), Map.entry("seven", "7"),
      Map.entry("eight", "8"), Map.entry("nine", "9"), Map.entry("ten", "10"), Map.entry("eleven", "11"),
      Map.entry("twelve", "12"), Map.entry("thirteen", "13"), Map.entry("fourteen", "14"),
      Map.entry("fifteen", "15"), Map.entry("sixteen", "16"), Map.entry("seventeen", "17"),
      Map.entry("eighteen", "18"), Map.entry("nineteen", "19"), Map.entry("twenty", "20"),
      Map.entry("thirty", "30"), Map.entry("forty", "40"), Map.entry("fifty", "50"), Map.entry("sixty", "60"),
      Map.entry("seventy", "70"), Map.entry("eighty", "80"), Map.entry("ninety", "90"),
      Map.entry("hundred", "100"), Map.entry("thousand", "1000"));

  /** 空欄で答えたときの区切り。画面の BLANK_SEPARATOR と同じ */
  private static final char BLANK_SEPARATOR = '|';

  /** 比べるための語の並び。小文字にし、句読点を除き、数を表す語は数字にする */
  public static List<String> words(String text) {
    List<String> out = new ArrayList<>();
    if (text == null) {
      return out;
    }
    String s = text.toLowerCase(Locale.ROOT).replace('’', '\'').replace('‘', '\'');
    // 語の途中のアポストロフィ(I'm)と小数点・桁区切り(3.5、1,000)だけ残し、ほかの記号は区切りにする
    s = s.replaceAll("(\\d),(\\d)", "$1$2");
    for (String raw : s.split("[^a-z0-9'.]+")) {
      String w = raw.replaceAll("^[.']+|[.']+$", "");
      if (w.isEmpty()) {
        continue;
      }
      out.add(NUMBERS.getOrDefault(w, w));
    }
    return out;
  }

  public static Score grade(String expected, String typed) {
    return grade(expected, typed, Set.of());
  }

  /** names は採点しない語(DictationNames。小文字)。英文からも書き取った文からも除いて数える */
  public static Score grade(String expected, String typed, Collection<String> names) {
    Set<String> skip = Set.copyOf(names);
    if (typed != null && typed.indexOf(BLANK_SEPARATOR) >= 0) {
      return gradeBlanks(words(expected), typed, skip);
    }
    List<String> a = words(expected).stream().filter(w -> !DictationNames.isSkipped(w, skip)).toList();
    List<String> b = words(typed).stream().filter(w -> !DictationNames.isSkipped(w, skip)).toList();
    int[][] dp = new int[a.size() + 1][b.size() + 1];
    for (int i = a.size() - 1; i >= 0; i--) {
      for (int j = b.size() - 1; j >= 0; j--) {
        dp[i][j] = a.get(i).equals(b.get(j)) ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }
    return new Score(dp[0][0], a.size());
  }

  /** 枠の位置どうしで比べる(別の空欄に入れた語は正解にしない) */
  private static Score gradeBlanks(List<String> expected, String typed, Set<String> skip) {
    String[] parts = typed.split("\\|", -1);
    int correct = 0;
    int total = 0;
    for (int i = 0; i < expected.size(); i++) {
      String word = expected.get(i);
      if (DictationNames.isSkipped(word, skip)) {
        continue;
      }
      total++;
      if (i < parts.length && words(parts[i]).equals(List.of(word))) {
        correct++;
      }
    }
    return new Score(correct, total);
  }
}
