package com.example.backend.idiom;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Component;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.json.JsonMapper;

import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;

/**
 * 追加候補を確かめた結果(resources/idiom-candidate-results.json)。夜間の作業が書き足す。
 * 一覧に足した語句が入力と違う形(came up with → come up with)のときと、見送ったときに、画面で理由を出すため
 */
@Component
public class IdiomCandidateResults {

  static final String LOCATION = "idiom-candidate-results.json";

  /**
   * @param candidate 利用者が入れた語句(そのまま)
   * @param result    added(一覧に足した) / rejected(見送った)
   * @param note      画面に出す説明(日本語)
   */
  public record Result(String candidate, String result, String note) {
  }

  private final Map<String, Result> byCandidate = new LinkedHashMap<>();

  @Autowired
  public IdiomCandidateResults(JsonMapper jsonMapper) {
    try (InputStream in = new ClassPathResource(LOCATION).getInputStream()) {
      List<Result> results = jsonMapper.readValue(in, new TypeReference<List<Result>>() {
      });
      // 同じ語句をもう一度確かめたときは、後ろの結果を使う
      results.forEach(r -> byCandidate.put(key(r.candidate()), r));
    } catch (IOException e) {
      throw new UncheckedIOException("追加候補の結果の読み込みに失敗しました: " + LOCATION, e);
    }
  }

  public Optional<Result> find(String candidate) {
    return Optional.ofNullable(byCandidate.get(key(candidate)));
  }

  static String key(String phrase) {
    return phrase.toLowerCase(Locale.ROOT);
  }
}
