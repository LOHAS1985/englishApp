package com.example.backend.dictation;

import java.util.ArrayList;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * ディクテーションの解答表示に出す、文ごとの日本語訳。リスニング問題集の日本語訳はセット全体で1つなので、
 * 日本語の文に分けて、英文の文に割り当てる。
 * <ul>
 * <li>日本語の文の数と英文の文の数が同じなら、順に1対1で対応させる</li>
 * <li>違うとき(英文2文を日本語1文にまとめた訳など)は、文字数の比で、全体の中の位置が重なる文を対応させる。
 * 日本語の1文が英文の複数の文にまたがるときは、そのどちらにも同じ日本語を付ける</li>
 * </ul>
 * 訳の話者名(「女性:」「男性2:」)は除く。
 */
final class DictationTranslations {

  private DictationTranslations() {
  }

  private static final Pattern SPEAKER = Pattern.compile("^(?:男性|女性)\\d?[:：]\\s*");
  /** 。！？(と、その後ろの閉じかっこ)までを1文にする。句点で終わらない末尾も1文 */
  private static final Pattern SENTENCE = Pattern.compile("[^。！？!?]*[。！？!?]+[」』）)]*|[^。！？!?]+$");
  /** 日本語の1文が、英文の1文と、短い方の長さのこの割合以上重なったら、その英文の訳に入れる */
  private static final double MIN_OVERLAP = 0.5;

  /** 日本語訳を文に分ける(話者名は除く) */
  static List<String> split(String translation) {
    List<String> out = new ArrayList<>();
    if (translation == null) {
      return out;
    }
    for (String line : translation.split("\\R")) {
      String text = SPEAKER.matcher(line.strip()).replaceFirst("");
      Matcher m = SENTENCE.matcher(text);
      while (m.find()) {
        String s = m.group().strip();
        if (!s.isEmpty()) {
          out.add(s);
        }
      }
    }
    return out;
  }

  /**
   * 英文の文ごとの日本語訳。同じ長さのリストを返す(訳が無い・対応できない文は null)。
   *
   * @param english 英文(文ごと)
   * @param translation セット全体の日本語訳
   */
  static List<String> align(List<String> english, String translation) {
    List<String> ja = split(translation);
    List<String> out = new ArrayList<>();
    if (ja.isEmpty() || english.isEmpty()) {
      english.forEach(e -> out.add(null));
      return out;
    }
    if (ja.size() == english.size()) {
      return new ArrayList<>(ja);
    }
    double[] enEdge = edges(english.stream().map(String::length).toList());
    double[] jaEdge = edges(ja.stream().map(String::length).toList());
    for (int i = 0; i < english.size(); i++) {
      StringBuilder sb = new StringBuilder();
      int best = -1;
      double bestOverlap = 0;
      for (int j = 0; j < ja.size(); j++) {
        double overlap = Math.min(enEdge[i + 1], jaEdge[j + 1]) - Math.max(enEdge[i], jaEdge[j]);
        if (overlap <= 0) {
          continue;
        }
        double shorter = Math.min(enEdge[i + 1] - enEdge[i], jaEdge[j + 1] - jaEdge[j]);
        if (overlap >= MIN_OVERLAP * shorter) {
          sb.append(ja.get(j));
        }
        if (overlap > bestOverlap) {
          bestOverlap = overlap;
          best = j;
        }
      }
      if (sb.length() == 0 && best >= 0) {
        sb.append(ja.get(best));
      }
      out.add(sb.length() == 0 ? null : sb.toString());
    }
    return out;
  }

  /** 各文の境の位置(全体を 0〜1 とした割合)。長さ n 個に対して n+1 個 */
  private static double[] edges(List<Integer> lengths) {
    double total = lengths.stream().mapToInt(Integer::intValue).sum();
    double[] edges = new double[lengths.size() + 1];
    double sum = 0;
    for (int i = 0; i < lengths.size(); i++) {
      sum += lengths.get(i);
      edges[i + 1] = total == 0 ? 1.0 : sum / total;
    }
    return edges;
  }
}
