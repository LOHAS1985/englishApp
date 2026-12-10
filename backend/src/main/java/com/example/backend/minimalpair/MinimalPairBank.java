package com.example.backend.minimalpair;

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
 * 聞き分け(音が似た2語)のペア。resources/questions/minimalpairs/*.json を読み込む(1ファイルに複数件)。
 * 出題・採点は画面が同梱のペア(frontend/src/generated/minimalPairs.json)で行い、記録だけ {@link MinimalPairController} が受ける。
 * 音声は frontend/public/minimal-pairs/&lt;ID&gt;-a.mp3・-b.mp3(scripts/audio/minimal-pairs.py で作る)。
 */
@Component
public class MinimalPairBank {

  private static final Logger logger = LoggerFactory.getLogger(MinimalPairBank.class);

  /**
   * @param category 音の違い(例: l / r)
   * @param a        1つ目の語。ipaA はその発音記号(米音)
   * @param tipJa    違いの出し方の説明(日本語)
   */
  public record MinimalPair(String id, String category, String a, String ipaA, String b, String ipaB, String tipJa,
      String exampleA, String exampleAJa, String exampleB, String exampleBJa) {

    /** 読み上げた側("a" または "b")が正しい値か */
    public static boolean isSide(String side) {
      return "a".equals(side) || "b".equals(side);
    }
  }

  private final Map<String, MinimalPair> byId = new LinkedHashMap<>();

  @Autowired
  public MinimalPairBank(JsonMapper jsonMapper) {
    String location = "classpath:questions/minimalpairs/*.json";
    try {
      Resource[] files = new PathMatchingResourcePatternResolver().getResources(location);
      Arrays.sort(files, Comparator.comparing(Resource::getFilename));
      for (Resource file : files) {
        try (InputStream in = file.getInputStream()) {
          List<MinimalPair> pairs = jsonMapper.readValue(in, new TypeReference<List<MinimalPair>>() {
          });
          for (MinimalPair pair : pairs) {
            if (byId.putIfAbsent(pair.id(), pair) != null) {
              throw new IllegalStateException("聞き分けの ID が重複しています: " + pair.id() + " (" + file.getFilename() + ")");
            }
          }
        }
      }
    } catch (IOException e) {
      throw new UncheckedIOException("聞き分けのペアの読み込みに失敗しました: " + location, e);
    }
    logger.info("minimal pair bank loaded: {} pairs", byId.size());
  }

  public List<MinimalPair> all() {
    return new ArrayList<>(byId.values());
  }

  public Optional<MinimalPair> findById(String id) {
    return Optional.ofNullable(byId.get(id));
  }
}
