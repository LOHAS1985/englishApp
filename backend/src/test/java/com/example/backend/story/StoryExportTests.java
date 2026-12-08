package com.example.backend.story;

import org.junit.jupiter.api.Test;
import tools.jackson.databind.json.JsonMapper;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import java.util.stream.Stream;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * 画面に同梱する物語(frontend/src/generated/stories/*.json)が、バックエンドの物語と一致しているか。
 * 画面は本文・日本語訳・設問(正解・解説を含む)をサーバーを待たずに出し、採点もその場で行う。
 * 物語を変えたのに書き出し直していなければ CI で失敗する。書き出し直すには {@code ./scripts/export-questions.sh}。
 *
 * <p>
 * 一覧用の index.json(題名・著者・話ごとの語数と段落数)と、物語ごとのファイル(開いた物語の分だけ読み込む)に分ける。
 */
class StoryExportTests {

  private static final JsonMapper MAPPER = JsonMapper.builder().build();
  private static final Path OUT = Path.of("..", "frontend", "src", "generated", "stories");

  record PartSummary(int no, int words, int paragraphs) {
  }

  record Summary(String id, String title, String titleJa, String author, Integer year, String genre,
      List<PartSummary> parts) {
  }

  @Test
  void frontendStoriesAreUpToDate() throws IOException {
    StoryBank bank = new StoryBank(MAPPER);
    Map<String, String> files = new TreeMap<>();
    List<Summary> index = bank.all().stream()
        .map(s -> new Summary(s.id(), s.title(), s.titleJa(), s.author(), s.year(), s.genre(),
            s.parts().stream().map(p -> new PartSummary(p.no(), p.words(), p.paragraphs().size())).toList()))
        .toList();
    files.put("index.json", MAPPER.writeValueAsString(index) + "\n");
    bank.all().forEach(s -> files.put(s.id() + ".json", MAPPER.writeValueAsString(s) + "\n"));

    if (Boolean.getBoolean("export.write")) {
      if (Files.exists(OUT)) {
        try (Stream<Path> old = Files.walk(OUT)) {
          for (Path p : old.sorted(Comparator.reverseOrder()).filter(p -> !p.equals(OUT)).toList()) {
            Files.delete(p);
          }
        }
      }
      for (Map.Entry<String, String> e : files.entrySet()) {
        Path file = OUT.resolve(e.getKey());
        Files.createDirectories(file.getParent());
        Files.writeString(file, e.getValue(), StandardCharsets.UTF_8);
      }
      return;
    }
    for (Map.Entry<String, String> e : files.entrySet()) {
      Path file = OUT.resolve(e.getKey());
      assertThat(Files.exists(file) ? Files.readString(file, StandardCharsets.UTF_8).replace("\r\n", "\n") : "")
          .as(file + " が古くなっています。./scripts/export-questions.sh を実行してください")
          .isEqualTo(e.getValue());
    }
    if (Files.exists(OUT)) {
      try (Stream<Path> found = Files.walk(OUT)) {
        List<String> existing = found.filter(Files::isRegularFile)
            .map(p -> OUT.relativize(p).toString().replace('\\', '/')).toList();
        assertThat(existing).as("書き出し対象に無いファイルがあります。./scripts/export-questions.sh で作り直してください")
            .containsExactlyInAnyOrderElementsOf(files.keySet());
      }
    }
  }
}
