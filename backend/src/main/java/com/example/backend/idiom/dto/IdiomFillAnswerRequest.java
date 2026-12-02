package com.example.backend.idiom.dto;

import java.time.Instant;

/**
 * イディオム穴埋めの解答の記録。採点は画面で済ませているが、サーバーも同じ規則で採点し直して保存する。
 *
 * @param durationSeconds 出題から解答までの秒数(学習時間の記録用。答えを見たときも数える)
 * @param clientRequestId 画面の送信待ちの列が付ける解答ごとの ID(再送で二重に保存しないため。無ければ null)
 * @param answeredAt      解いた時刻(送信が遅れても解いた日に数えるため。無ければ受信時刻)
 */
public record IdiomFillAnswerRequest(String idiomId, String answer, Integer durationSeconds,
    String clientRequestId, Instant answeredAt) {
}
