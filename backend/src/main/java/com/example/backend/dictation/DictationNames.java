package com.example.backend.dictation;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.TreeSet;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * ディクテーションで採点しない語の判定。次のものを採点しない。
 * <ul>
 * <li>人名・会社名・地名・通りの名前など、つづりを聞き取れない固有名詞(下記)</li>
 * <li>数(数字・数を表す語。番号・時刻・金額・数量。書き方が何通りもあるため)</li>
 * <li>1文字ずつ読む文字(B-O-B、Room B)、P.M. のような略語、大文字だけの略語(ID・HR・CEO)</li>
 * <li>メールアドレス・ウェブのアドレス</li>
 * <li>言いよどみの音(Hmm・Uh・Oh)</li>
 * </ul>
 * 固有名詞は、文の中ほどで大文字で始まる語とし、文頭の語は、人名の一覧にあるか、同じセットの別の文で固有名詞と判定された語だけとする。
 * 曜日・月・言語や国籍・呼び名(Mom など)・Mr/Ms は、一般の語なので採点する。
 * 判定を誤っても、採点から外れる語が増えるだけで、点が下がることはない。
 * 固有名詞と大文字の略語、アドレスは、セットごとの一覧(書き出しの names)にして、画面の features/dictation/dictationGrade.ts が受けて採点する。
 * 数・1文字・言いよどみは、語の形から決める({@link #isSkipped})ので、画面にも同じ規則を持つ。
 */
public final class DictationNames {

  private DictationNames() {
  }

  private static final Pattern TOKEN = Pattern.compile("[A-Za-z0-9'’.]+");
  private static final Pattern ACRONYM = Pattern.compile("^[A-Z]{2,}(?:'s)?$");
  private static final Pattern ADDRESS = Pattern
      .compile("\\S+@\\S+|(?:https?://|www\\.)\\S+|\\b[\\w-]+\\.(?:com|org|net|jp|edu|gov)\\b");
  private static final Pattern DOTTED_ABBREVIATION = Pattern.compile("^[a-z](?:\\.[a-z])+$");

  /** 言いよどみの音(つづりが決まっていない) */
  private static final Set<String> FILLERS = Set.of("hmm", "hm", "mm", "mmm", "uh", "um", "er", "erm", "ah", "oh", "ooh",
      "huh", "aha");

  /** 大文字だけで書かれていても、ふつうの語として採点する語(IT のあとに出る it を、セットごと採点から外さないため) */
  private static final Set<String> SHORT_WORDS = Set.of("it", "us", "or", "as", "is", "be", "am", "an", "in", "on", "at",
      "to", "so", "no", "he", "me", "we", "do", "go", "my", "by", "up", "if", "of", "ok");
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
        if (ACRONYM.matcher(raw).matches() && !SHORT_WORDS.contains(base)) {
          names.add(base);
        }
        if (CAPITALIZED.matcher(raw).matches() && !isCommon(base) && (!atStart || FIRST_NAMES.contains(base))) {
          names.add(base);
        }
        // 文の終わりの記号(. ! ?)のあとが次の文頭。敬称の「Ms.」は文の終わりではない
        atStart = endsSentence && !ABBREVIATIONS.contains(base);
      }
    }
    for (String sentence : sentences) {
      // メールアドレス・ウェブのアドレスは、含まれる語をすべて採点しない
      Matcher a = ADDRESS.matcher(sentence);
      while (a.find()) {
        for (String w : DictationGrader.words(a.group())) {
          names.add(w);
        }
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

  /**
   * 採点しない語か。key は {@link DictationGrader#words} の形(小文字。数を表す語は数字)、names は {@link #of} の結果。
   * 画面の dictationGrade.ts の isSkipped と同じ規則にする。
   */
  public static boolean isSkipped(String key, Set<String> names) {
    return names.contains(key) || names.contains(base(key)) || Character.isDigit(key.charAt(0))
        || (key.length() == 1 && !key.equals("a") && !key.equals("i")) || FILLERS.contains(key)
        || DOTTED_ABBREVIATION.matcher(key).matches();
  }
}
