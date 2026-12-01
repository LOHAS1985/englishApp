package com.example.backend.idiom;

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
 * イディオム(句動詞・慣用句・ビジネス語句)の一覧。resources/questions/idioms/*.json を読み込む(1ファイルに複数件)。
 * 一覧は画面に同梱して表示し(frontend/src/generated/idioms.json)、4択の練習は語彙問題(questions/vocab、point が「イディオム(…)」)で行う。
 */
@Component
public class IdiomBank {

  private static final Logger logger = LoggerFactory.getLogger(IdiomBank.class);

  /**
   * @param category ビジネス / 句動詞 / 慣用句 / 口語・比喩
   * @param level    どの試験・場面で役立つか(TOEIC / 英検準1級 / 物語・会話)
   */
  public record Idiom(String id, String phrase, String meaningJa, String example, String exampleJa,
      String category, String level) {
  }

  private final Map<String, Idiom> byId = new LinkedHashMap<>();

  @Autowired
  public IdiomBank(JsonMapper jsonMapper) {
    String location = "classpath:questions/idioms/*.json";
    try {
      Resource[] files = new PathMatchingResourcePatternResolver().getResources(location);
      Arrays.sort(files, Comparator.comparing(Resource::getFilename));
      for (Resource file : files) {
        try (InputStream in = file.getInputStream()) {
          List<Idiom> idioms = jsonMapper.readValue(in, new TypeReference<List<Idiom>>() {
          });
          for (Idiom idiom : idioms) {
            if (byId.putIfAbsent(idiom.id(), idiom) != null) {
              throw new IllegalStateException("イディオムの ID が重複しています: " + idiom.id() + " (" + file.getFilename() + ")");
            }
          }
        }
      }
    } catch (IOException e) {
      throw new UncheckedIOException("イディオムの読み込みに失敗しました: " + location, e);
    }
    logger.info("idiom bank loaded: {} idioms", byId.size());
  }

  public List<Idiom> all() {
    return new ArrayList<>(byId.values());
  }

  public Optional<Idiom> findById(String id) {
    return Optional.ofNullable(byId.get(id));
  }

  /**
   * 穴埋め(入力)の答え合わせ用に、語句を比べやすい形にする。大文字小文字・前後と途中の余分な空白・
   * 文末の記号・アポストロフィの種類の違いは無視する(綴りの違いは不正解)
   */
  public static String normalize(String text) {
    if (text == null) {
      return "";
    }
    return text.toLowerCase().replace('’', '\'').trim().replaceAll("[.,!?;:]+$", "").trim().replaceAll("\\s+", " ");
  }
}
