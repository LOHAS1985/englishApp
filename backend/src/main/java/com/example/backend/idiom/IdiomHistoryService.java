package com.example.backend.idiom;

import com.example.backend.config.CurrentUserProvider;
import com.example.backend.idiom.dto.IdiomHistoryItem;
import com.example.backend.stats.StudyLogRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

/** イディオムの最近の解答。4択・穴埋めの解答は学習ログに残っているので、そこから引く(一覧から消えた語は除く) */
@Service
public class IdiomHistoryService {

  /** 学習ログの形式(IdiomController の穴埋め・4択が書く値) */
  static final List<String> ITEM_TYPES = List.of(IdiomController.ITEM_TYPE, "idiom-choice");

  private final StudyLogRepository studyLogRepository;
  private final UserIdiomService userIdiomService;
  private final CurrentUserProvider currentUserProvider;

  public IdiomHistoryService(StudyLogRepository studyLogRepository, UserIdiomService userIdiomService,
      CurrentUserProvider currentUserProvider) {
    this.studyLogRepository = studyLogRepository;
    this.userIdiomService = userIdiomService;
    this.currentUserProvider = currentUserProvider;
  }

  @Transactional(readOnly = true)
  public List<IdiomHistoryItem> recent() {
    return studyLogRepository
        .findTop10ByUserIdAndItemTypeInOrderByIdDesc(currentUserProvider.getCurrentUserId(), ITEM_TYPES).stream()
        .flatMap(log -> userIdiomService.findById(log.getItemId()).stream()
            .map(idiom -> new IdiomHistoryItem(idiom.id(), idiom.phrase(), log.getCorrectCount() != null && log.getCorrectCount() > 0,
                log.getCreatedAt())))
        .toList();
  }
}
