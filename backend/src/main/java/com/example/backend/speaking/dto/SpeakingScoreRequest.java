package com.example.backend.speaking.dto;

/**
 * 採点リクエスト。問題の内容はサーバー側の問題集から setId で引く。
 *
 * @param part            1 = ナレーション、2〜4 = Q&A の質問番号
 * @param transcript      話した内容の文字起こし(ブラウザの音声認識。利用者が直したものを含む)
 * @param speakingSeconds 録音した秒数(速さの目安に使う)。分からなければ null
 * @param audioWavBase64  録音(16kHz・モノラルの WAV を base64 で)。発音・抑揚・間の採点に使う。無ければ null(文字起こしだけで採点する)
 */
public record SpeakingScoreRequest(String setId, int part, String transcript, Integer speakingSeconds,
    String audioWavBase64) {

  /** 音声なしで採点する場合(文字起こしだけ) */
  public SpeakingScoreRequest(String setId, int part, String transcript, Integer speakingSeconds) {
    this(setId, part, transcript, speakingSeconds, null);
  }
}
