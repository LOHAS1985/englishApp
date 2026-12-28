package com.example.backend.dictation;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.List;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

/**
 * ディクテーションの解答表示に出す、文ごとの日本語訳。
 * <p>リスニング問題集の日本語訳は、台本の1行に訳の1行が対応している。まず行で対応させ、行の中の文は次の順で割り当てる。
 * <ul>
 * <li>対応表(questions/dictation/translation-groups.json)に行があれば、それに従う</li>
 * <li>英文が1文なら、その行の日本語をすべて付ける。日本語が1文なら、行の英文すべてに同じ日本語を付ける</li>
 * <li>文の数が同じなら、順に1対1で対応させる</li>
 * <li>文の数が違い対応表にも無いときは、推測せず、行の日本語全体を付ける(DictationBankTests が CI で検出する)</li>
 * </ul>
 * 文字数の比で割り振る以前の方法は、別の文の訳が出ることがあったのでやめた。
 * 訳の話者名(「女性:」「男性2:」)は除く。
 */
final class DictationTranslations {

  private DictationTranslations() {
  }

  private static final Pattern SPEAKER = Pattern.compile("^(?:男性|女性)\\d?[:：]\\s*");
  /** 。！？(と、その後ろの閉じかっこ)までを1文にする。句点で終わらない末尾も1文 */
  private static final Pattern SENTENCE = Pattern.compile("[^。！？!?]*[。！？!?]+[」』）)]*|[^。！？!?]+$");

  /** 日本語訳を行ごと・文ごとに分ける(空の行と話者名は除く) */
  static List<List<String>> split(String translation) {
    List<List<String>> out = new ArrayList<>();
    for (String line : lines(translation)) {
      List<String> sentences = new ArrayList<>();
      Matcher m = SENTENCE.matcher(SPEAKER.matcher(line).replaceFirst(""));
      while (m.find()) {
        String s = m.group().strip();
        if (!s.isEmpty()) {
          sentences.add(s);
        }
      }
      out.add(sentences);
    }
    return out;
  }

  /**
   * 英文の文を、台本の行ごとに分ける。文は台本の順に並んでいる前提で、前の文より後ろから探す。
   * 台本に無い文があるときは空のリスト(区間を作り直していない状態。DictationBankTests が検出する)
   */
  static List<List<String>> byLine(List<String> english, String script) {
    List<String> lines = lines(script);
    List<List<String>> out = new ArrayList<>();
    lines.forEach(l -> out.add(new ArrayList<>()));
    int line = 0;
    int from = 0;
    for (String sentence : english) {
      while (line < lines.size() && lines.get(line).indexOf(sentence, from) < 0) {
        line++;
        from = 0;
      }
      if (line == lines.size()) {
        return List.of();
      }
      from = lines.get(line).indexOf(sentence, from) + sentence.length();
      out.get(line).add(sentence);
    }
    return out;
  }

  private static List<String> lines(String text) {
    if (text == null) {
      return List.of();
    }
    return Arrays.stream(text.split("\\R")).map(String::strip).filter(l -> !l.isEmpty()).toList();
  }

  /**
   * 英文の文ごとの日本語訳。同じ長さのリストを返す(訳が無い・対応できない文は null)。
   *
   * @param english 英文(文ごと。台本の順)
   * @param script 台本
   * @param translation セット全体の日本語訳(台本と同じ行数)
   * @param groups 対応表。行の番号(空の行を除いて0始まり)ごとに、英文の文ごとの日本語の文の番号(1始まり)
   */
  static List<String> align(List<String> english, String script, String translation,
      Map<Integer, List<List<Integer>>> groups) {
    List<List<String>> en = byLine(english, script);
    List<List<String>> ja = split(translation);
    if (en.isEmpty() || en.size() != ja.size()) {
      return Collections.nCopies(english.size(), null);
    }
    List<String> out = new ArrayList<>();
    for (int line = 0; line < en.size(); line++) {
      out.addAll(alignLine(en.get(line).size(), ja.get(line), groups.get(line)));
    }
    return out;
  }

  private static List<String> alignLine(int english, List<String> ja, List<List<Integer>> group) {
    if (ja.isEmpty()) {
      return Collections.nCopies(english, null);
    }
    if (group != null && group.size() == english) {
      return group.stream()
          .map(numbers -> numbers.stream().map(n -> ja.get(n - 1)).collect(Collectors.joining()))
          .toList();
    }
    if (english == ja.size()) {
      return ja;
    }
    return Collections.nCopies(english, String.join("", ja));
  }
}
