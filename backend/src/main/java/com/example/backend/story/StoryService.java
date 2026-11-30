package com.example.backend.story;

import com.example.backend.common.PracticeRecord;
import com.example.backend.common.PracticeRecordRepository;
import com.example.backend.config.CurrentUserProvider;
import com.example.backend.stats.StudyLogService;
import com.example.backend.story.StoryBank.Part;
import com.example.backend.story.StoryBank.Question;
import com.example.backend.story.StoryBank.Story;
import com.example.backend.story.dto.StoryDtos.BookmarkRequest;
import com.example.backend.story.dto.StoryDtos.CompleteRequest;
import com.example.backend.story.dto.StoryDtos.CompleteResult;
import com.example.backend.story.dto.StoryDtos.ProgressView;
import com.example.backend.story.dto.StoryDtos.QuestionResult;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

/**
 * 読書(物語)。しおりの保存と、話ごとの理解確認の採点・記録を行う。
 * 本文・日本語訳・設問は画面に同梱しているので、出題の API は無い(画面が採点してすぐ見せ、記録だけをここへ送る)。
 */
@Service
public class StoryService {

  /**
   * 学習ログの技能(feature)と形式。読書は読解に入れず、単独の技能「story」として数える
   * (利用者の指示。今日のメニュー・弱点分析・経験値の技能ボーナスには入れない)
   */
  static final String SKILL = "story";
  static final String TYPE = "story";
  static final String FEATURE = "story";

  private final StoryBank bank;
  private final StoryProgressRepository progressRepository;
  private final PracticeRecordRepository recordRepository;
  private final StudyLogService studyLogService;
  private final CurrentUserProvider currentUserProvider;

  public StoryService(StoryBank bank, StoryProgressRepository progressRepository,
      PracticeRecordRepository recordRepository, StudyLogService studyLogService,
      CurrentUserProvider currentUserProvider) {
    this.bank = bank;
    this.progressRepository = progressRepository;
    this.recordRepository = recordRepository;
    this.studyLogService = studyLogService;
    this.currentUserProvider = currentUserProvider;
  }

  public List<ProgressView> progress() {
    return progressRepository.findByUserId(currentUserProvider.getCurrentUserId()).stream()
        .map(StoryService::view)
        .toList();
  }

  /** しおりを付ける。話・段落の番号が範囲外なら受け付けない */
  @Transactional
  public ProgressView saveBookmark(String storyId, BookmarkRequest request) {
    Story story = story(storyId);
    Part part = story.part(request.partNo())
        .orElseThrow(() -> new IllegalArgumentException("話の番号が正しくありません"));
    if (request.paragraphNo() < 0 || request.paragraphNo() >= part.paragraphs().size()) {
      throw new IllegalArgumentException("段落の番号が正しくありません");
    }
    StoryProgress progress = progressOf(storyId);
    progress.setBookmark(request.partNo(), request.paragraphNo(), now());
    return view(progressRepository.save(progress));
  }

  /**
   * 話の理解確認を採点し、解答の記録・学習ログを残して、読了に入れる。しおりは次の話の先頭へ進める。
   * 同じ clientRequestId の再送は、記録を足さずに採点結果だけ返す。
   */
  @Transactional
  public CompleteResult complete(String storyId, int partNo, CompleteRequest request) {
    Story story = story(storyId);
    Part part = story.part(partNo).orElseThrow(() -> new IllegalArgumentException("話の番号が正しくありません"));
    List<String> answers = request.answers() == null ? List.of() : request.answers();

    List<QuestionResult> results = new ArrayList<>();
    int score = 0;
    for (int i = 0; i < part.questions().size(); i++) {
      Question q = part.questions().get(i);
      String selected = i < answers.size() && answers.get(i) != null ? answers.get(i).trim().toUpperCase() : "";
      boolean correct = q.answer().equals(selected);
      score += correct ? 1 : 0;
      results.add(new QuestionResult(correct, selected, q.answer(), q.explanation()));
    }

    String itemId = storyId + "-" + partNo;
    LocalDateTime now = now();
    if (!studyLogService.isRecorded(request.clientRequestId())) {
      Long userId = currentUserProvider.getCurrentUserId();
      for (int i = 0; i < results.size(); i++) {
        QuestionResult r = results.get(i);
        recordRepository.save(new PracticeRecord(userId, FEATURE, itemId, i + 1,
            r.selected().isEmpty() ? null : r.selected(), r.correct()));
      }
      studyLogService.log(SKILL, TYPE, itemId, score, part.questions().size(), request.durationSeconds(),
          request.clientRequestId(), now);
    }

    StoryProgress progress = progressOf(storyId);
    progress.markCompleted(partNo, now);
    Integer next = story.part(partNo + 1).map(Part::no).orElse(null);
    if (next != null) {
      progress.setBookmark(next, 0, now);
    }
    progressRepository.save(progress);
    return new CompleteResult(score, part.questions().size(), results, next);
  }

  private Story story(String storyId) {
    return bank.findById(storyId).orElseThrow(() -> new IllegalArgumentException("物語が見つかりません"));
  }

  private StoryProgress progressOf(String storyId) {
    Long userId = currentUserProvider.getCurrentUserId();
    return progressRepository.findByUserIdAndStoryId(userId, storyId)
        .orElseGet(() -> new StoryProgress(userId, storyId, now()));
  }

  private static LocalDateTime now() {
    return LocalDateTime.now(StudyLogService.JST);
  }

  private static ProgressView view(StoryProgress p) {
    return new ProgressView(p.getStoryId(), p.getBookmarkPart(), p.getBookmarkParagraph(), p.completedPartList(),
        p.getUpdatedAt());
  }
}
