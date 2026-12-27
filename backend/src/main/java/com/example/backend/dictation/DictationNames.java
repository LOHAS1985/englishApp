package com.example.backend.dictation;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.TreeSet;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * ディクテーションで採点しない語(人名・会社名・地名・通りの名前など、つづりを聞き取れない固有名詞)の判定。
 * 文の中ほどで大文字で始まる語を固有名詞とし、文頭の語は、人名の一覧にあるか、同じセットの別の文で固有名詞と判定された語だけを固有名詞とする。
 * 曜日・月・言語や国籍・呼び名(Mom など)・Mr/Ms・大文字だけの略語(ID・IT)は、一般の語なので採点する。
 * 判定を誤っても、採点から外れる語が増えるだけで、点が下がることはない。
 * 画面の features/dictation/dictationGrade.ts は、ここで決めた語の一覧(セットごと。書き出しの names)を受けて採点する。
 */
public final class DictationNames {

  private DictationNames() {
  }

  private static final Pattern TOKEN = Pattern.compile("[A-Za-z0-9'’.]+");
  private static final Pattern CAPITALIZED = Pattern.compile("^[A-Z][a-z]+(?:'s)?$");

  /** 大文字で始まっても、固有名詞ではない語(曜日・月・祝日・言語や国籍・呼び名・敬称・その他) */
  private static final Set<String> COMMON = Set.of(
      "monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday",
      "january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november",
      "december", "christmas", "thanksgiving", "halloween", "easter",
      "english", "spanish", "french", "german", "italian", "japanese", "chinese", "korean", "american", "british",
      "european", "asian", "canadian", "australian", "mexican", "indian", "african",
      "mom", "dad", "mother", "father", "grandpa", "grandma", "mr", "ms", "mrs", "dr", "prof", "professor",
      "okay", "internet", "web", "wi", "fi", "email",
      // 題名などの中で大文字になる機能語(同じセットの The や Of を、すべて採点から外さないため)
      "the", "a", "an", "of", "and", "in", "on", "at", "to", "for", "with", "by", "from");

  /** 文頭にあっても人名とする名(文の中ほどで出ない名のために持つ) */
  private static final Set<String> FIRST_NAMES = Set.copyOf(List.of(
      "tom", "kevin", "ken", "lisa", "richard", "jake", "emma", "raj", "ahmed", "julia", "ravi", "lena", "jamal", "ana",
      "rosa", "karen", "mark", "kate", "rachel", "robert", "henry", "michael", "jack", "daniel", "paul", "greg", "max",
      "kim", "sarah", "john", "james", "david", "mary", "anna", "peter", "linda", "susan", "jennifer", "jessica",
      "laura", "maria", "sam", "ben", "alex", "chris", "jim", "joe", "steve", "tim", "andrew", "brian", "george",
      "nancy", "helen", "carol", "amy", "anne", "alice", "emily", "olivia", "sophia", "lucy", "nina", "tina", "mia",
      "ella", "grace", "hannah", "megan", "nicole", "diana", "eric", "adam", "oliver", "william", "thomas", "charles",
      "matt", "nick", "ryan", "sean", "luke", "ethan", "noah", "liam", "jun", "yuki", "ken", "mei", "wei", "li", "chen",
      "hiro", "sato", "tanaka", "carlos", "jose", "luis", "miguel", "pablo", "ali", "omar", "hassan", "priya", "anil",
      "amit", "sanjay", "deepak"));

  private static final Set<String> ABBREVIATIONS = Set.of("mr", "ms", "mrs", "dr", "prof", "st", "jr", "sr");

  /** 採点しない語の一覧(小文字。「's」は除く)。文のリストは1セット分。ここに入った語は、セットの中のどの位置でも採点しない */
  public static List<String> of(List<String> sentences) {
    Set<String> names = new TreeSet<>();
    for (String sentence : sentences) {
      boolean atStart = true;
      Matcher m = TOKEN.matcher(sentence);
      while (m.find()) {
        String raw = m.group().replace('’', '\'');
        boolean endsSentence = raw.endsWith(".") || (m.end() < sentence.length() && "!?".indexOf(sentence.charAt(m.end())) >= 0);
        raw = raw.replaceAll("^[.']+|[.']+$", "");
        if (raw.isEmpty()) {
          continue;
        }
        String base = base(raw);
        if (CAPITALIZED.matcher(raw).matches() && !isCommon(base) && (!atStart || FIRST_NAMES.contains(base))) {
          names.add(base);
        }
        // 文の終わりの記号(. ! ?)のあとが次の文頭。敬称の「Ms.」は文の終わりではない
        atStart = endsSentence && !ABBREVIATIONS.contains(base);
      }
    }
    return new ArrayList<>(names);
  }

  /** 一般の語か(曜日・月・言語などは複数形も) */
  private static boolean isCommon(String base) {
    return COMMON.contains(base) || (base.endsWith("s") && COMMON.contains(base.substring(0, base.length() - 1)));
  }

  /** 小文字にし、所有の「's」を除いた形 */
  static String base(String token) {
    String lower = token.toLowerCase(Locale.ROOT);
    return lower.endsWith("'s") ? lower.substring(0, lower.length() - 2) : lower;
  }

  /** 採点しない語か。names は {@link #of} の結果(小文字) */
  public static boolean isName(String key, Set<String> names) {
    return names.contains(key) || names.contains(base(key));
  }
}
