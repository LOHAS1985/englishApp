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
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * イディオム(句動詞・慣用句・ビジネス語句)の一覧。resources/questions/idioms/*.json を読み込む(1ファイルに複数件)。
 * 一覧は画面に同梱して表示し(frontend/src/generated/idioms.json)、4択・穴埋めの練習も、この一覧から画面で作る(frontend/src/features/idioms/idiomRules.ts)。
 * 穴埋めは例文の **…** の部分を空欄にして、画面で出題・採点する(記録だけ {@link IdiomController} が受ける)。
 */
@Component
public class IdiomBank {

  private static final Logger logger = LoggerFactory.getLogger(IdiomBank.class);

  /**
   * @param category   ビジネス / 句動詞 / 慣用句 / 口語・比喩
   * @param level      どの試験・場面で役立つか(TOEIC / 英検準1級 / 物語・会話)
   * @param difficulty 水準(単語帳の水準と同じ。1=600点・2=730点・3=860点・4=930点/英検準1級)
   */
  public record Idiom(String id, String phrase, String meaningJa, String example, String exampleJa,
      String category, String level, int difficulty) {

    /** 例文の中で **…** に囲まれた部分(活用した語句。穴埋めの答え)。1つだけ入れる */
    private static final Pattern MARKED = Pattern.compile("\\*\\*(.+?)\\*\\*");

    /** 穴埋めの答え(例文に入っている活用形。例: came up with)。印が無ければ原形 */
    public String blank() {
      Matcher m = MARKED.matcher(example);
      return m.find() ? m.group(1) : phrase;
    }

    /** 穴埋めの答えとして合っているか。大文字小文字・余分な空白・アポストロフィの種類は区別しない */
    public boolean matches(String typed) {
      return typed != null && normalize(typed).equals(normalize(blank()));
    }

    static String normalize(String s) {
      return s.replace('’', '\'').trim().replaceAll("\\s+", " ").toLowerCase(Locale.ROOT);
    }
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
}
