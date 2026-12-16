package com.example.backend.dictation;

import com.example.backend.listening.ListeningQuestionBank;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.json.JsonMapper;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * 画面に同梱するディクテーションのデータ(frontend/src/generated/dictation.json)が、バックエンドと一致しているか。
 * 変えたのに書き出し直していなければ CI で失敗する。書き出し直すには {@code ./scripts/export-questions.sh}。
 */
class DictationExportTests {

  private static final JsonMapper MAPPER = JsonMapper.builder().build();
  private static final Path OUT = Path.of("..", "frontend", "src", "generated", "dictation.json");

  @Test
  void frontendDictationIsUpToDate() throws IOException {
    String expected = MAPPER.writeValueAsString(new DictationBank(MAPPER, new ListeningQuestionBank(MAPPER)).all())
        + "\n";
    if (Boolean.getBoolean("export.write")) {
      Files.writeString(OUT, expected, StandardCharsets.UTF_8);
      return;
    }
    assertThat(Files.exists(OUT) ? Files.readString(OUT, StandardCharsets.UTF_8).replace("\r\n", "\n") : "")
        .as(OUT + " が古くなっています。./scripts/export-questions.sh を実行してください")
        .isEqualTo(expected);
  }
}
