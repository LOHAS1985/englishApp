package com.example.backend.story;

import com.example.backend.story.dto.StoryDtos.BookmarkRequest;
import com.example.backend.story.dto.StoryDtos.CompleteRequest;
import com.example.backend.story.dto.StoryDtos.CompleteResult;
import com.example.backend.story.dto.StoryDtos.ProgressView;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/** 読書(物語)。しおり・読み進みと、話ごとの理解確認の記録 */
@RestController
@RequestMapping("/api/stories")
public class StoryController {

  private final StoryService service;

  public StoryController(StoryService service) {
    this.service = service;
  }

  @GetMapping("/progress")
  public List<ProgressView> progress() {
    return service.progress();
  }

  @PutMapping("/{storyId}/bookmark")
  public ProgressView bookmark(@PathVariable String storyId, @RequestBody BookmarkRequest request) {
    return service.saveBookmark(storyId, request);
  }

  @PostMapping("/{storyId}/parts/{partNo}/complete")
  public CompleteResult complete(@PathVariable String storyId, @PathVariable int partNo,
      @RequestBody CompleteRequest request) {
    return service.complete(storyId, partNo, request);
  }
}
