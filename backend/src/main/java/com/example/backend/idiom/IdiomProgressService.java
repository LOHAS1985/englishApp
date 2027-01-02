package com.example.backend.idiom;

import com.example.backend.config.CurrentUserProvider;
import com.example.backend.idiom.dto.IdiomProgressView;
import com.example.backend.stats.StudyLogService;
import com.example.backend.wordbook.WordbookColor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;

/** イディオムの色と復習の状態の読み書き */
@Service
public class IdiomProgressService {

  private final IdiomProgressRepository repository;
  private final CurrentUserProvider currentUserProvider;

  public IdiomProgressService(IdiomProgressRepository repository, CurrentUserProvider currentUserProvider) {
    this.repository = repository;
    this.currentUserProvider = currentUserProvider;
  }

  @Transactional(readOnly = true)
  public List<IdiomProgressView> list() {
    return repository.findByUserId(currentUserProvider.getCurrentUserId()).stream().map(IdiomProgressService::view).toList();
  }

  /** 解答を反映する。間違えたら赤になる */
  @Transactional
  public IdiomProgressView record(String idiomId, boolean correct) {
    LocalDateTime now = LocalDateTime.now(StudyLogService.JST);
    IdiomProgress progress = findOrCreate(idiomId, now);
    progress.recordAnswer(correct, now);
    return view(repository.save(progress));
  }

  @Transactional
  public IdiomProgressView setColor(String idiomId, String color) {
    WordbookColor parsed;
    try {
      parsed = WordbookColor.valueOf(color == null ? "" : color.trim().toUpperCase());
    } catch (IllegalArgumentException e) {
      throw new IllegalArgumentException("色は NONE・RED・YELLOW・BLUE のどれかです");
    }
    LocalDateTime now = LocalDateTime.now(StudyLogService.JST);
    IdiomProgress progress = findOrCreate(idiomId, now);
    progress.setColor(parsed, now);
    return view(repository.save(progress));
  }

  @Transactional
  public IdiomProgressView setImportant(String idiomId, boolean important) {
    LocalDateTime now = LocalDateTime.now(StudyLogService.JST);
    IdiomProgress progress = findOrCreate(idiomId, now);
    progress.setImportant(important, now);
    return view(repository.save(progress));
  }

  private IdiomProgress findOrCreate(String idiomId, LocalDateTime now) {
    Long userId = currentUserProvider.getCurrentUserId();
    return repository.findByUserIdAndIdiomId(userId, idiomId).orElseGet(() -> new IdiomProgress(userId, idiomId, now));
  }

  private static IdiomProgressView view(IdiomProgress p) {
    return new IdiomProgressView(p.getIdiomId(), p.getColor().name(), p.getTimesAsked(), p.getTimesCorrect(),
        p.getReviewStage(), p.getNextDueDate(), p.getLastAskedAt(), p.isImportant());
  }
}
