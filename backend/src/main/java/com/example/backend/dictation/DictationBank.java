package com.example.backend.dictation;

import com.example.backend.common.QuestionSetBank.QuestionSet;
import com.example.backend.listening.ListeningQuestionBank;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Component;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.json.JsonMapper;

import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

/**
 * ディクテーション(1文ずつの書き取り)の出題元。リスニング問題集の台本を文に分け、
 * 事前生成した音声(&lt;セットID&gt;.mp3)の中で各文を読んでいる区間を添えたもの。
 * 区間は resources/questions/dictation/timings.json(scripts/audio/dictation_timings.py が無音の位置から作る)。
 * 出題・採点は画面が同梱のデータ(frontend/src/generated/dictation.json)で行い、記録だけ {@link DictationController} が受ける。
 */
@Component
public class DictationBank {

  private static final Logger logger = LoggerFactory.getLogger(DictationBank.class);
  static final String LOCATION = "questions/dictation/timings.json";
  /** 1行の英文と日本語の文の数が合わないところの対応表。{@link DictationTranslations#align} */
  static final String GROUPS_LOCATION = "questions/dictation/translation-groups.json";

  /**
   * 1文。start・end は音声の中での開始・終了(秒)。
   * ja は日本語訳(セット全体の訳を文に割り当てたもの。{@link DictationTranslations}。対応できなければ null)
   */
  public record Sentence(String text, double start, double end, String ja) {
  }

  /**
   * 1セット。type・difficulty・title はリスニング問題集のもの。
   * names は採点しない語(人名・会社名・地名など。{@link DictationNames})
   */
  public record DictationSet(String setId, String type, Integer difficulty, String title, List<Sentence> sentences,
      List<String> names) {
  }

  private final Map<String, DictationSet> byId = new LinkedHashMap<>();

  public DictationBank(JsonMapper jsonMapper, ListeningQuestionBank listening) {
    Map<String, List<Sentence>> timings;
    try (InputStream in = new ClassPathResource(LOCATION).getInputStream()) {
      timings = jsonMapper.readValue(in, new TypeReference<LinkedHashMap<String, List<Sentence>>>() {
      });
    } catch (IOException e) {
      throw new UncheckedIOException("ディクテーションの区間を読み込めません: " + LOCATION, e);
    }
    Map<String, Map<Integer, List<List<Integer>>>> groups = loadGroups(jsonMapper);
    for (Map.Entry<String, List<Sentence>> e : timings.entrySet()) {
      Optional<QuestionSet> set = listening.findById(e.getKey());
      if (set.isEmpty()) {
        // リスニングの問題を消したのに区間が残っている。出題しない(DictationBankTests が CI で検出する)
        logger.warn("dictation: listening set {} not found", e.getKey());
        continue;
      }
      QuestionSet s = set.get();
      List<Sentence> timed = e.getValue();
      List<String> ja = DictationTranslations.align(timed.stream().map(Sentence::text).toList(), s.script(),
          s.translation(), groups.getOrDefault(s.id(), Map.of()));
      List<Sentence> sentences = new ArrayList<>();
      for (int i = 0; i < timed.size(); i++) {
        Sentence t = timed.get(i);
        sentences.add(new Sentence(t.text(), t.start(), t.end(), ja.get(i)));
      }
      sentences = List.copyOf(sentences);
      byId.put(s.id(), new DictationSet(s.id(), s.type(), s.difficulty(), s.title(), sentences,
          DictationNames.of(sentences.stream().map(Sentence::text).toList())));
    }
    logger.info("dictation: loaded {} sets", byId.size());
  }

  static Map<String, Map<Integer, List<List<Integer>>>> loadGroups(JsonMapper jsonMapper) {
    try (InputStream in = new ClassPathResource(GROUPS_LOCATION).getInputStream()) {
      return jsonMapper.readValue(in, new TypeReference<LinkedHashMap<String, Map<Integer, List<List<Integer>>>>>() {
      });
    } catch (IOException e) {
      throw new UncheckedIOException("ディクテーションの訳の対応表を読み込めません: " + GROUPS_LOCATION, e);
    }
  }

  public Optional<DictationSet> findById(String setId) {
    return Optional.ofNullable(byId.get(setId));
  }

  public List<DictationSet> all() {
    return new ArrayList<>(byId.values());
  }
}
