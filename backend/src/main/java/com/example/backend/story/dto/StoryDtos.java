package com.example.backend.story.dto;

import java.time.LocalDateTime;
import java.util.List;

/** 読書(物語)の API で受け渡す形 */
public final class StoryDtos {

  private StoryDtos() {
  }

  /** @param paragraphNo 段落の番号(0 から。0 は話の先頭) */
  public record BookmarkRequest(int partNo, int paragraphNo) {
  }

  /**
   * 話の理解確認の解答。clientRequestId は、再送しても記録が二重にならないための印(省略可)
   *
   * @param answers 設問ごとの記号(A〜D。未解答は空)
   */
  public record CompleteRequest(List<String> answers, Integer durationSeconds, String clientRequestId) {
  }

  public record QuestionResult(boolean correct, String selected, String answer, String explanation) {
  }

  /** @param nextPartNo 次の話の番号。最後の話なら null */
  public record CompleteResult(int score, int total, List<QuestionResult> results, Integer nextPartNo) {
  }

  public record ProgressView(String storyId, int bookmarkPart, int bookmarkParagraph, List<Integer> completedParts,
      LocalDateTime updatedAt) {
  }
}
