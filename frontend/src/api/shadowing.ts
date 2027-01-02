/** シャドーイング(リスニングの音声に重ねて声に出す練習)。client.ts から再エクスポートしているので、呼び出し側の import は変えなくてよい */
import { postJson } from "./http";
import { enqueueAnswer, historyRows } from "./outbox";
import { setAttemptsFromSentences } from "./picker";

// 文と音声はディクテーションと同じもの(api/dictation.ts の loadDictationSets)を使う。

/** 録音を聞いた AI のフィードバック(参考値) */
export interface ShadowingFeedback {
  /** 0〜4(4 = 原音に近く自然) */
  score: number;
  /** 聞き取りにくかった・抜けた語(英文にある語だけ) */
  unclearWords: string[];
  feedback: string;
  tip: string;
}

/**
 * 1文の練習を記録する。判定は画面で済ませているので、送信待ちの列に入れて裏で送る(サーバーも同じ規則で採点し直す)。
 * 列の分類は listening だが、学習ログの技能はサーバーが speaking として数える。
 */
export function recordShadowing(
  setId: string,
  sentenceIndex: number,
  spoken: string,
  plays: number,
  durationSeconds: number,
  correct: boolean,
) {
  enqueueAnswer("shadowing", "/api/shadowing/answer", { setId, sentenceIndex, spoken, plays, durationSeconds }, [
    { itemId: `${setId}:${sentenceIndex}`, questionNo: 1, correct },
  ]);
}

/** 出し直しの判定に使う、セットごとの解答(新しい順) */
export const shadowingAttempts = () => setAttemptsFromSentences(historyRows("shadowing"));

/** 録音(WAV の base64)を AI に聞かせる。録音はこの間だけ使われ、サーバーには保存しない */
export function fetchShadowingFeedback(setId: string, sentenceIndex: number, audioWavBase64: string) {
  return postJson<ShadowingFeedback>(
    "/api/shadowing/feedback",
    { setId, sentenceIndex, audioWavBase64 },
    "AI のフィードバックを取得できませんでした",
    // AI の判定は時間がかかることがあり、画面が「AI が聞いています」を出すので、起動中の通知は出さない
    { background: true },
  );
}
