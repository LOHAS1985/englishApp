package com.example.backend.wordbook;

import com.example.backend.common.QuestionBankLoader;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;
import tools.jackson.databind.json.JsonMapper;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.Collection;
import java.util.HexFormat;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

/**
 * 同梱の単語(resources/questions/wordbook/*.json)。起動時に利用者の単語帳へ入れる・更新する。
 * resources/questions/wordbook-later/*.json は、今の目標(TOEIC 930・英検準1級)には早い難しい語として
 * いったん外した同梱語。単語帳には入れず、すでに入っていれば起動時に外す({@link BundledWordSeeder})。
 * ファイルを wordbook に戻せば、同じ ID のまま単語帳に戻る
 */
@Component
public class BundledWordBank {

  /**
   * 1語分。訳と例文は作成時に決めたもの。
   *
   * @param pos   品詞(v 動詞・adj 形容詞・n 名詞・adv 副詞・prep 前置詞・conj 接続詞)。4択の誤答を同じ品詞から選ぶのに使う
   * @param level 水準(1=600点・2=730点・3=860点・4=930点/英検準1級。無ければ 2)。一覧に出して絞り込みに使う(出題の順には使わない)
   * @param senses 品詞ごとの主な意味。meaningJa は出題に使う意味(例文での意味)なので、それだけを見て
   *               ほかの品詞・意味が無いと思い込まないよう、一覧と解答後に並べて出す(DB には持たない)
   */
  public record BundledWord(String id, String word, String pos, Integer level, String meaningJa, Example example,
      List<Sense> senses) {

    /** senses を持たない語(テストなど) */
    public BundledWord(String id, String word, String pos, Integer level, String meaningJa, Example example) {
      this(id, word, pos, level, meaningJa, example, List.of());
    }
  }

  /** 品詞(動詞・名詞・形容詞・副詞)ごとの主な意味 */
  public record Sense(String pos, String meaningJa) {
  }

  /**
   * answer は例文中の対象語(変化形のことがある)。ja は例文の訳。
   * accept は穴埋めの別解(頭文字・文字数・訳が同じで、どの文にしても区別できない類義語。例: hampered に対する hindered)。
   * 無ければ空。DB には持たず、解答のときに同梱語から引く
   */
  public record Example(String en, String answer, String ja, List<String> accept) {

    public Example(String en, String answer, String ja) {
      this(en, answer, ja, List.of());
    }

    public List<String> accept() {
      return accept == null ? List.of() : accept;
    }
  }

  /** いったん外した語を置くフォルダ(questions/ の下) */
  static final String LATER_FEATURE = "wordbook-later";

  private final List<BundledWord> all;
  /** いったん外した語(単語帳には入れない) */
  private final List<BundledWord> later;
  /** ID→同梱語と、見出し語(小文字)→同梱語。利用者の単語帳の語から、品詞ごとの意味を引くのに使う */
  private final Map<String, BundledWord> byId;
  private final Map<String, BundledWord> byWord;

  @Autowired
  public BundledWordBank(JsonMapper jsonMapper) {
    this(QuestionBankLoader.load(jsonMapper, "wordbook", BundledWord[].class, BundledWord::id).values(),
        QuestionBankLoader.load(jsonMapper, LATER_FEATURE, BundledWord[].class, BundledWord::id).values());
  }

  /** テスト用。JSON を読まず、渡した語をそのまま使う */
  BundledWordBank(Collection<BundledWord> all) {
    this(all, List.of());
  }

  /** テスト用。JSON を読まず、渡した語(単語帳に入れる語と、いったん外した語)をそのまま使う */
  BundledWordBank(Collection<BundledWord> all, Collection<BundledWord> later) {
    this.all = List.copyOf(all);
    this.later = List.copyOf(later);
    this.byId = this.all.stream().collect(Collectors.toUnmodifiableMap(BundledWord::id, w -> w, (a, b) -> a));
    this.byWord = this.all.stream()
        .collect(Collectors.toUnmodifiableMap(w -> w.word().toLowerCase(Locale.ROOT), w -> w, (a, b) -> a));
  }

  /**
   * 語の品詞ごとの意味。同梱語から入れた語は ID で、利用者が登録した語は見出し語(変化形も同じ語として)で
   * 同梱語を引く。同梱語に無い語は空
   */
  public List<Sense> sensesOf(String bundledId, String word) {
    BundledWord found = bundledId == null ? null : byId.get(bundledId);
    if (found == null && word != null) {
      found = byWord.get(word.toLowerCase(Locale.ROOT));
      if (found == null) {
        found = all.stream().filter(w -> WordForms.sameWord(w.word(), word)).findFirst().orElse(null);
      }
    }
    return found == null || found.senses() == null ? List.of() : found.senses();
  }

  /** 同梱語の穴埋めの別解。同梱語でない語(手動・読解から登録した語)は空 */
  public List<String> acceptedAnswersOf(String bundledId) {
    BundledWord found = bundledId == null ? null : byId.get(bundledId);
    return found == null || found.example() == null ? List.of() : found.example().accept();
  }

  public List<BundledWord> all() {
    return all;
  }

  /** いったん外した語(questions/wordbook-later)。単語帳には入れない */
  public List<BundledWord> later() {
    return later;
  }

  /** いったん外した語の ID */
  Set<String> laterIds() {
    return later.stream().map(BundledWord::id).collect(Collectors.toUnmodifiableSet());
  }

  /**
   * 同梱の内容(語・訳・例文)のハッシュ(先頭16桁)。JSON を直すと変わるので、起動時に前回と比べて
   * 単語帳へ反映するかを決める(版の数字を手で上げ忘れても、直した内容が反映される)
   */
  String contentHash() {
    try {
      MessageDigest digest = MessageDigest.getInstance("SHA-256");
      for (BundledWord item : all) {
        String line = String.join("\u0001", item.id(), item.word(), String.valueOf(item.pos()),
            String.valueOf(item.level()), item.meaningJa(), item.example().en(), item.example().answer(),
            item.example().ja());
        digest.update(line.getBytes(StandardCharsets.UTF_8));
        digest.update((byte) '\n');
      }
      // 外した語が変わったときも反映する(単語帳から外す)
      for (BundledWord item : later) {
        digest.update(("later\u0001" + item.id() + "\u0001" + item.word()).getBytes(StandardCharsets.UTF_8));
        digest.update((byte) '\n');
      }
      return HexFormat.of().formatHex(digest.digest()).substring(0, 16);
    } catch (NoSuchAlgorithmException e) {
      throw new IllegalStateException(e);
    }
  }
}
