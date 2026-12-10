package com.example.backend.story;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.core.io.Resource;
import org.springframework.core.io.support.PathMatchingResourcePatternResolver;
import org.springframework.stereotype.Component;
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
 * 読書(物語)の問題集。resources/questions/stories/*.json を読み込む(1ファイル = 1つの物語)。
 * 物語はパブリックドメインの名作を、英検準1級・TOEIC 800〜930点向け(CEFR B2〜C1)に書き直したもの。
 * 1つの物語は数話(part)に分かれ、1話は段落ごとの英文と日本語訳、理解確認の設問(4択)を持つ。
 */
@Component
public class StoryBank {

  private static final Logger logger = LoggerFactory.getLogger(StoryBank.class);

  public record Question(String question, List<String> choices, String answer, String explanation) {
  }

  public record Paragraph(String en, String ja) {
  }

  public record Part(int no, List<Paragraph> paragraphs, List<Question> questions) {

    /** 英文の語数(一覧と読了の記録に使う) */
    public int words() {
      return paragraphs.stream().mapToInt(p -> p.en().trim().split("\\s+").length).sum();
    }
  }

  /**
   * 物語のジャンル(一覧の分類)。画面の表示名は frontend/src/features/stories/storyGenres.ts にある。
   * 追加するときは、両方に足す(StoryBankTests が、全物語のジャンルがここにあることを確かめる)
   */
  public static final List<String> GENRES = List.of("drama", "fable", "mystery", "horror", "adventure", "fantasy", "twist");

  /**
   * @param year  原作の発表年
   * @param genre {@link #GENRES} のどれか
   */
  public record Story(String id, String title, String titleJa, String author, Integer year, String genre,
      List<Part> parts) {

    public Optional<Part> part(int no) {
      return parts.stream().filter(p -> p.no() == no).findFirst();
    }
  }

  private final Map<String, Story> byId = new LinkedHashMap<>();

  @Autowired
  public StoryBank(JsonMapper jsonMapper) {
    String location = "classpath:questions/stories/*.json";
    try {
      Resource[] files = new PathMatchingResourcePatternResolver().getResources(location);
      Arrays.sort(files, Comparator.comparing(Resource::getFilename));
      for (Resource file : files) {
        try (InputStream in = file.getInputStream()) {
          Story story = jsonMapper.readValue(in, Story.class);
          if (byId.putIfAbsent(story.id(), story) != null) {
            throw new IllegalStateException("物語の ID が重複しています: " + story.id() + " (" + file.getFilename() + ")");
          }
        }
      }
    } catch (IOException e) {
      throw new UncheckedIOException("物語の読み込みに失敗しました: " + location, e);
    }
    logger.info("story bank loaded: {} stories", byId.size());
  }

  /** テスト用。問題集の代わりに、渡した物語を使う */
  StoryBank(List<Story> stories) {
    stories.forEach(s -> byId.put(s.id(), s));
  }

  public List<Story> all() {
    return new ArrayList<>(byId.values());
  }

  public Optional<Story> findById(String id) {
    return Optional.ofNullable(byId.get(id));
  }
}
