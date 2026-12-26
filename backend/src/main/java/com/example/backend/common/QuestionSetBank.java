package com.example.backend.common;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import tools.jackson.databind.json.JsonMapper;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.function.UnaryOperator;

/**
 * 文章(またはリスニングのスクリプト)1つに複数の設問が付くセット問題の問題集。
 * リーディング(TOEIC Part 6 / 7、英検の長文)とリスニングで共通に使う。
 */
public class QuestionSetBank {

  private static final Logger logger = LoggerFactory.getLogger(QuestionSetBank.class);

  /**
   * @param difficulty 設問ごとの難易度(1〜5)。付いているのは TOEIC Part 2 だけで、無ければ null(セットの難易度を使う)。
   *                   Part 2 は設問が1問ずつ独立しているので、セットではなく設問ごとに決める(docs/difficulty-criteria.md の 6)
   */
  public record SetQuestion(
      String question,
      Integer difficulty,
      List<String> choices,
      String answer,
      String explanation) {
  }

  /**
   * 写真の問題の写真。src は画面の基準パス(public/ からの相対パス)、credit は出典とライセンス(CC BY 系は表示が必要)
   */
  public record SetImage(String src, String credit) {
  }

  /**
   * @param passage    リーディングの本文(Part 6 の空所は [1] [2] ... と表記)。リスニングでは null
   * @param script     リスニングの台本("Man: ..." のように話者ラベル付き)。リーディングでは null
   * @param situation  英検リスニング Part 3 の状況説明など、画面に先に表示する文。不要なら null
   * @param graphic    TOEIC Part 3/4 の図表問題で見る表・図(等幅フォントで表示するテキスト)。不要なら null
   * @param difficulty 難易度(1〜3)。省略時は Difficulty が形式ごとに推定する
   * @param theme      話題({@link Themes} のいずれか)。英検の大問2・3・リスニング Part 2 は必須(話題の偏りをテストで検査)
   * @param image      写真を見る問題(TOEIC Part 1)の写真。無ければ null
   */
  public record QuestionSet(
      String id,
      String type,
      String title,
      String passage,
      String script,
      String situation,
      String graphic,
      String translation,
      List<SetQuestion> questions,
      Integer difficulty,
      String theme,
      SetImage image) {
  }

  private final Map<String, QuestionSet> byId;
  private final List<QuestionSet> all;
  private final Map<String, Integer> difficulty;

  public QuestionSetBank(JsonMapper jsonMapper, String feature) {
    this(jsonMapper, feature, UnaryOperator.identity());
  }

  /** @param normalizer 読み込んだセットを補完する処理(TOEIC Part 2 の台本を設問から組み立てるなど) */
  protected QuestionSetBank(JsonMapper jsonMapper, String feature, UnaryOperator<QuestionSet> normalizer) {
    Map<String, QuestionSet> loaded = QuestionBankLoader.load(jsonMapper, feature, QuestionSet[].class,
        QuestionSet::id);
    this.byId = new java.util.LinkedHashMap<>();
    loaded.forEach((id, set) -> byId.put(id, normalizer.apply(set)));
    this.all = new ArrayList<>(byId.values());
    this.difficulty = Difficulty.assign(all, QuestionSet::id, QuestionSet::difficulty, QuestionSet::type,
        Difficulty::setScore);
    logger.info("{} question set bank loaded: {} sets", feature, all.size());
  }

  /** 出題候補の ID。type を指定するとその形式だけ(null なら全形式) */
  public List<String> ids(String type) {
    List<String> ids = all.stream()
        .filter(s -> type == null || type.isBlank() || s.type().equals(type))
        .map(QuestionSet::id)
        .toList();
    if (ids.isEmpty()) {
      throw new IllegalArgumentException("この形式の問題はまだ登録されていません: " + type);
    }
    return ids;
  }

  /** 難易度(1=基礎 / 2=標準 / 3=発展) */
  public int difficulty(String id) {
    return difficulty.getOrDefault(id, Difficulty.NORMAL);
  }

  public Optional<QuestionSet> findById(String id) {
    return Optional.ofNullable(byId.get(id));
  }

  public List<QuestionSet> all() {
    return List.copyOf(all);
  }

  /** 形式ごとのセット数(画面の選択肢表示用) */
  public Map<String, Long> countByType() {
    Map<String, Long> counts = new java.util.LinkedHashMap<>();
    for (QuestionSet s : all) {
      counts.merge(s.type(), 1L, Long::sum);
    }
    return counts;
  }
}
