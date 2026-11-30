package com.example.backend.story;

import com.example.backend.common.PracticeRecordRepository;
import com.example.backend.story.StoryBank.Part;
import com.example.backend.story.StoryBank.Story;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;

import java.util.stream.Collectors;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** 読書(物語)の API: しおり・理解確認の記録・読み進み(本番構成でも通る) */
@SpringBootTest(properties = "app.warmup=false")
@AutoConfigureMockMvc
class StoryApiTests {

  @Autowired
  private MockMvc mvc;
  @Autowired
  private StoryBank bank;
  @Autowired
  private PracticeRecordRepository records;

  private Story story() {
    return bank.all().get(0);
  }

  @Test
  void aBookmarkIsSavedAndReturnedInTheProgress() throws Exception {
    Story s = story();
    mvc.perform(put("/api/stories/" + s.id() + "/bookmark").contentType(MediaType.APPLICATION_JSON)
            .content("{\"partNo\":1,\"paragraphNo\":2}"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.bookmarkPart").value(1))
        .andExpect(jsonPath("$.bookmarkParagraph").value(2));

    mvc.perform(get("/api/stories/progress"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$[?(@.storyId=='" + s.id() + "')].bookmarkParagraph").value(2));
  }

  @Test
  void aBookmarkOutsideTheStoryIsRejected() throws Exception {
    mvc.perform(put("/api/stories/" + story().id() + "/bookmark").contentType(MediaType.APPLICATION_JSON)
            .content("{\"partNo\":99,\"paragraphNo\":0}"))
        .andExpect(status().isBadRequest());
    mvc.perform(put("/api/stories/nope/bookmark").contentType(MediaType.APPLICATION_JSON)
            .content("{\"partNo\":1,\"paragraphNo\":0}"))
        .andExpect(status().isBadRequest());
  }

  @Test
  void completingAPartRecordsTheAnswersOnceAndMovesTheBookmark() throws Exception {
    Story s = story();
    Part part = s.parts().get(0);
    String answers = part.questions().stream().map(q -> "\"" + q.answer() + "\"").collect(Collectors.joining(","));
    String body = "{\"answers\":[" + answers + "],\"durationSeconds\":300,\"clientRequestId\":\"story-test-"
        + s.id() + "\"}";
    long before = records.count();

    mvc.perform(post("/api/stories/" + s.id() + "/parts/1/complete").contentType(MediaType.APPLICATION_JSON)
            .content(body))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.score").value(3))
        .andExpect(jsonPath("$.total").value(3))
        .andExpect(jsonPath("$.nextPartNo").value(2));
    assertThat(records.count()).isEqualTo(before + 3);

    // 同じ送信の再送は、採点結果を返すだけで記録を足さない
    mvc.perform(post("/api/stories/" + s.id() + "/parts/1/complete").contentType(MediaType.APPLICATION_JSON)
            .content(body))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.score").value(3));
    assertThat(records.count()).isEqualTo(before + 3);

    mvc.perform(get("/api/stories/progress"))
        .andExpect(jsonPath("$[?(@.storyId=='" + s.id() + "')].completedParts[0]").value(1))
        .andExpect(jsonPath("$[?(@.storyId=='" + s.id() + "')].bookmarkPart").value(2));
  }
}
