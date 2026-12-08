package com.example.backend.story;

import com.example.backend.common.PracticeRecord;
import com.example.backend.common.PracticeRecordRepository;
import com.example.backend.config.CurrentUserProvider;
import com.example.backend.stats.StudyLogService;
import com.example.backend.story.StoryBank.Paragraph;
import com.example.backend.story.StoryBank.Part;
import com.example.backend.story.StoryBank.Question;
import com.example.backend.story.StoryBank.Story;
import com.example.backend.story.dto.StoryDtos.BookmarkRequest;
import com.example.backend.story.dto.StoryDtos.CompleteRequest;
import com.example.backend.story.dto.StoryDtos.CompleteResult;
import com.example.backend.story.dto.StoryDtos.ProgressView;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/** 読書(物語): しおり・読了の進み、理解確認の採点と記録 */
class StoryServiceTests {

  private static final Long USER = 1L;

  private static Part part(int no) {
    return new Part(no,
        List.of(new Paragraph("One two three four five.", "一二三"), new Paragraph("Six seven eight.", "四五六")),
        List.of(new Question("Q1?", List.of("a", "b", "c", "d"), "B", "解説1"),
            new Question("Q2?", List.of("a", "b", "c", "d"), "D", "解説2")));
  }

  private final StoryBank bank = new StoryBank(List.of(new Story("st900", "Title", "題", "Author", 1900, "drama",
      List.of(part(1), part(2)))));
  private final StoryProgressRepository progressRepository = mock(StoryProgressRepository.class);
  private final PracticeRecordRepository records = mock(PracticeRecordRepository.class);
  private final StudyLogService studyLog = mock(StudyLogService.class);
  private final CurrentUserProvider user = mock(CurrentUserProvider.class);
  private final StoryService service = new StoryService(bank, progressRepository, records, studyLog, user);
  private final List<StoryProgress> saved = new ArrayList<>();

  @BeforeEach
  void wire() {
    when(user.getCurrentUserId()).thenReturn(USER);
    when(progressRepository.findByUserIdAndStoryId(eq(USER), anyString()))
        .thenAnswer(i -> saved.stream().filter(p -> p.getStoryId().equals(i.getArgument(1))).findFirst());
    when(progressRepository.save(any(StoryProgress.class))).thenAnswer(i -> {
      StoryProgress p = i.getArgument(0);
      if (!saved.contains(p)) {
        saved.add(p);
      }
      return p;
    });
  }

  @Test
  void bookmarkIsSavedAndOverwritten() {
    ProgressView first = service.saveBookmark("st900", new BookmarkRequest(1, 1));
    assertThat(first.bookmarkPart()).isEqualTo(1);
    assertThat(first.bookmarkParagraph()).isEqualTo(1);

    ProgressView second = service.saveBookmark("st900", new BookmarkRequest(2, 0));
    assertThat(second.bookmarkPart()).isEqualTo(2);
    assertThat(saved).hasSize(1);
  }

  @Test
  void bookmarkOutsideTheStoryIsRejected() {
    assertThatThrownBy(() -> service.saveBookmark("nope", new BookmarkRequest(1, 0)))
        .isInstanceOf(IllegalArgumentException.class);
    assertThatThrownBy(() -> service.saveBookmark("st900", new BookmarkRequest(3, 0)))
        .isInstanceOf(IllegalArgumentException.class);
    assertThatThrownBy(() -> service.saveBookmark("st900", new BookmarkRequest(1, 2)))
        .isInstanceOf(IllegalArgumentException.class);
    assertThatThrownBy(() -> service.saveBookmark("st900", new BookmarkRequest(1, -1)))
        .isInstanceOf(IllegalArgumentException.class);
  }

  @Test
  void completingAPartGradesRecordsLogsAndMovesTheBookmarkToTheNextPart() {
    CompleteResult result = service.complete("st900", 1, new CompleteRequest(List.of("B", "A"), 400, "req-1"));

    assertThat(result.score()).isEqualTo(1);
    assertThat(result.total()).isEqualTo(2);
    assertThat(result.results().get(0).correct()).isTrue();
    assertThat(result.results().get(1).correct()).isFalse();
    assertThat(result.results().get(1).answer()).isEqualTo("D");
    assertThat(result.nextPartNo()).isEqualTo(2);

    ArgumentCaptor<PracticeRecord> record = ArgumentCaptor.forClass(PracticeRecord.class);
    verify(records, org.mockito.Mockito.times(2)).save(record.capture());
    assertThat(record.getAllValues().get(0).getItemId()).isEqualTo("st900-1");
    // 学習ログは単独の技能 story(読解には入れない。今日のメニューや弱点分析にも入らない)
    verify(studyLog).log(eq("story"), eq("story"), eq("st900-1"), eq(1), eq(2), eq(400), eq("req-1"), any());

    StoryProgress progress = saved.get(0);
    assertThat(progress.completedPartList()).containsExactly(1);
    assertThat(progress.getBookmarkPart()).isEqualTo(2);
    assertThat(progress.getBookmarkParagraph()).isZero();
  }

  @Test
  void theLastPartKeepsTheBookmarkAndHasNoNextPart() {
    service.saveBookmark("st900", new BookmarkRequest(2, 1));

    CompleteResult result = service.complete("st900", 2, new CompleteRequest(List.of("B", "D"), 300, null));

    assertThat(result.nextPartNo()).isNull();
    assertThat(saved.get(0).completedPartList()).containsExactly(2);
    assertThat(saved.get(0).getBookmarkPart()).isEqualTo(2);
  }

  @Test
  void aResentRequestIsGradedButNotRecordedTwice() {
    when(studyLog.isRecorded("req-1")).thenReturn(true);

    CompleteResult result = service.complete("st900", 1, new CompleteRequest(List.of("B", "D"), 400, "req-1"));

    assertThat(result.score()).isEqualTo(2);
    verify(records, never()).save(any(PracticeRecord.class));
    verify(studyLog, never()).log(anyString(), anyString(), anyString(), anyInt(), anyInt(), anyInt(), anyString(),
        any());
  }

  @Test
  void missingAnswersCountAsWrongAndUnknownPartsAreRejected() {
    CompleteResult result = service.complete("st900", 1, new CompleteRequest(List.of("B"), 100, null));
    assertThat(result.score()).isEqualTo(1);
    assertThat(result.results().get(1).selected()).isEmpty();

    assertThatThrownBy(() -> service.complete("st900", 9, new CompleteRequest(List.of(), 1, null)))
        .isInstanceOf(IllegalArgumentException.class);
  }

  @Test
  void partsKnowTheirWordCount() {
    assertThat(part(1).words()).isEqualTo(8);
    assertThat(bank.findById("st900").orElseThrow().part(2)).isPresent();
    assertThat(Optional.of(bank.findById("zz"))).isNotNull();
  }
}
