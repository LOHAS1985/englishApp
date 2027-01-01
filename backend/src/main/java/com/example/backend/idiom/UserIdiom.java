package com.example.backend.idiom;

import com.example.backend.idiom.IdiomBank.Idiom;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.time.LocalDateTime;

/** 利用者が追加したイディオム。画面と採点では、同梱の一覧の語句と同じ形({@link Idiom})にして扱う */
@Entity
@Table(name = "user_idioms")
public class UserIdiom {

  /** 種類・試験の欄に出す値(一覧の絞り込みで、追加した語句だけを出せる) */
  static final String LABEL = "自分で追加";

  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;

  @Column(name = "user_id", nullable = false)
  private Long userId;

  @Column(nullable = false, length = 100)
  private String phrase;

  @Column(name = "meaning_ja", nullable = false, length = 200)
  private String meaningJa;

  /** 例文(無ければ空文字)。あるときは、穴埋めの空欄にする部分を **…** で囲む */
  @Column(nullable = false, length = 300)
  private String example;

  @Column(name = "example_ja", nullable = false, length = 300)
  private String exampleJa;

  @Column(name = "created_at", nullable = false)
  private LocalDateTime createdAt;

  protected UserIdiom() {
  }

  public UserIdiom(Long userId, String phrase, String meaningJa, String example, String exampleJa, LocalDateTime now) {
    this.userId = userId;
    this.phrase = phrase;
    this.meaningJa = meaningJa;
    this.example = example;
    this.exampleJa = exampleJa;
    this.createdAt = now;
  }

  /** 水準は付けないので 0(画面は水準を出さない) */
  Idiom toIdiom() {
    return new Idiom(UserIdiomService.ID_PREFIX + id, phrase, meaningJa, example, exampleJa, LABEL, LABEL, 0);
  }

  public String getPhrase() { return phrase; }
}
