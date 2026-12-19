package com.example.backend.paraphrase;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.core.io.Resource;
import org.springframework.core.io.support.PathMatchingResourcePatternResolver;
import org.springframework.stereotype.Component;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.json.JsonMapper;

import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

/**
 * 言い換えドリルの問題。resources/questions/paraphrase/*.json を読み込む(1ファイルに複数件)。
 * 出題・採点は画面が同梱の問題(frontend/src/generated/paraphrase.json)で行い、記録だけ {@link ParaphraseController} が受ける。
 */
@Component
public class ParaphraseBank {

  private static final Logger logger = LoggerFactory.getLogger(ParaphraseBank.class);

  /** 語句の言い換え(本文の下線の表現に最も近い意味を選ぶ) */
  public static final String KIND_WORD = "word";
  /** 文の言い換え(本文の一文と同じ内容を表す文を選ぶ) */
  public static final String KIND_SENTENCE = "sentence";

  public record Choice(String label, String text) {
  }

  /**
   * @param kind   word または sentence
   * @param target kind が word のとき、sentence の中で下線を引く語句(1回だけ現れる)。sentence のときは null
   */
  public record Question(String id, String kind, Integer difficulty, String sentence, String target,
      List<Choice> choices, String answer, String explanation, String translation) {
  }

  private final Map<String, Question> byId = new LinkedHashMap<>();

  @Autowired
  public ParaphraseBank(JsonMapper jsonMapper) {
    String location = "classpath:questions/paraphrase/*.json";
    try {
      Resource[] files = new PathMatchingResourcePatternResolver().getResources(location);
      Arrays.sort(files, Comparator.comparing(Resource::getFilename));
      for (Resource file : files) {
        try (InputStream in = file.getInputStream()) {
          List<Question> questions = jsonMapper.readValue(in, new TypeReference<List<Question>>() {
          });
          for (Question q : questions) {
            if (byId.putIfAbsent(q.id(), q) != null) {
              throw new IllegalStateException("言い換えの ID が重複しています: " + q.id() + " (" + file.getFilename() + ")");
            }
          }
        }
      }
    } catch (IOException e) {
      throw new UncheckedIOException("言い換えの問題の読み込みに失敗しました: " + location, e);
    }
    logger.info("paraphrase bank loaded: {} questions", byId.size());
  }

  public List<Question> all() {
    return new ArrayList<>(byId.values());
  }

  public Optional<Question> findById(String id) {
    return Optional.ofNullable(byId.get(id));
  }
}
