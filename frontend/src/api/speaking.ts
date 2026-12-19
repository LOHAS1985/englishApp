/** スピーキング(英検二次の面接形式)の API。client.ts から再エクスポートしているので、呼び出し側の import は変えなくてよい */

import { excludeParam, fetchHistory } from "./common";
import { getJson, jsonBody, postJson, send } from "./http";
import type { CriterionScore } from "./writing";

// スピーキング(英検二次の面接形式)
interface InterviewQuestion {
  no: number;
  question: string;
  sampleAnswer: string;
}

export interface SpeakingSet {
  id: string;
  title: string;
  instruction: string;
  firstSentence: string;
  scenes: string[];
  narrationSample: string;
  questions: InterviewQuestion[];
}

/** @param resumeId 下書きを復元するとき、前回のセットをそのまま出し直す */
export async function fetchSpeakingSet(exclude?: string | null, resumeId?: string) {
  const resume = resumeId ? `&resumeId=${encodeURIComponent(resumeId)}` : "";
  return getJson<SpeakingSet>(
    `/api/speaking/question?${excludeParam(exclude)}${resume}`,
    "問題の取得に失敗しました",
  );
}

/** 1セット取り組んだ(模範解答を見た)ことを学習ログに残す */
export async function completeSpeakingSet(setId: string, durationSeconds: number) {
  await send("/api/speaking/complete", "記録の保存に失敗しました", jsonBody("POST", { setId, durationSeconds }), undefined, {
    background: true,
  });
}

export interface SpeakingScoreResult {
  content: CriterionScore;
  structure: CriterionScore;
  vocabulary: CriterionScore;
  grammar: CriterionScore;
  /** 利用者の答えを直した英語の例 */
  betterAnswer: string;
  total: number;
  /** 発音・抑揚・間の目安(0〜4)。合計には入らない参考値。録音を送らなかった採点や、古い履歴には無い */
  pronunciation?: CriterionScore | null;
  /** 英検準1級 二次試験の配点での目安(ナレーション 15点・質疑応答 5点)。古い履歴や、AI が返さなかったときは無い */
  official?: OfficialScore | null;
  /** アティチュード(積極性・明瞭な声・自然な応答)の目安(0〜3点) */
  attitude?: CriterionScore | null;
}

export interface OfficialScore {
  score: number;
  max: number;
  feedback: string;
}

/**
 * 話した内容の文字起こしを AI で採点する。録音(WAV の base64)を添えると、発音・抑揚・間の目安も出す。
 * 録音はこの採点の間だけ使われ、サーバーには保存しない。
 * @param part 1 = ナレーション、2〜4 = Q&A の質問番号
 */
export async function scoreSpeakingAnswer(
  setId: string,
  part: number,
  transcript: string,
  speakingSeconds?: number,
  audioWavBase64?: string,
) {
  return postJson<SpeakingScoreResult>(
    "/api/speaking/score",
    { setId, part, transcript, speakingSeconds, audioWavBase64 },
    "採点に失敗しました",
    // AI の採点は数十秒かかることがあり、画面が「採点中」を出すので、起動中の通知は出さない
    { background: true },
  );
}

export interface SpeakingHistoryItem {
  id: number;
  setId: string;
  title: string;
  /** 1 = ナレーション、2〜4 = Q&A の質問番号 */
  part: number;
  transcript: string;
  speakingSeconds: number | null;
  result: SpeakingScoreResult;
  createdAt: string;
}

export const fetchSpeakingHistory = () => fetchHistory<SpeakingHistoryItem>("speaking", "採点履歴の取得に失敗しました");
