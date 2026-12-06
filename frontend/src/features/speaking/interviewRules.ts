import type { SpeakingScoreResult, SpeakingSet } from "../../api/client";
import { ATTITUDE_MAX } from "./officialTotal";

/**
 * 英検準1級 二次面接の通し模試の順番と制限時間。本番と同じく、カードを黙読する準備 1分 → ナレーション 2分 →
 * 質疑応答(面接委員が1問ずつ質問。1問 1分)。質問の数は問題集のセットのとおり(このアプリは3問)。
 */
export const PREP_SECONDS = 60;
export const NARRATION_SECONDS = 120;
export const QUESTION_SECONDS = 60;

/** 英検の配点(ナレーション 15点・質疑応答 1問 5点)。未回答・採点の失敗でも、満点の計算に含める */
const NARRATION_MAX = 15;
const QUESTION_MAX = 5;

/** パート番号の並び(1 = ナレーション、2〜 = 質疑応答の質問番号) */
export const partsOf = (set: SpeakingSet) => [1, ...set.questions.map((q) => q.no)];

export const maxOfPart = (part: number) => (part === 1 ? NARRATION_MAX : QUESTION_MAX);

export const partLabel = (part: number) => (part === 1 ? "ナレーション" : `質疑応答 No.${part - 1}`);

/** 1パートの答え(録音の文字起こしと、録音した秒数。録音そのものは採点まで端末に持つだけで保存しない) */
export interface PartAnswer {
  transcript: string;
  seconds: number | undefined;
  audio: Blob | null;
}

export interface MockTotal {
  score: number;
  max: number;
  /** 回答したパートがすべて採点でき、配点の目安も付いた(合計が確定した)か */
  complete: boolean;
}

/**
 * 通し模試の合計(英検の配点での目安)。未回答のパートと配点が付かなかったパートは 0点として数える。
 * アティチュードは面接全体で1つなので、パートごとの目安の平均を四捨五入する(officialTotal と同じ)
 */
export function mockTotal(results: Record<number, SpeakingScoreResult>, parts: number[], answered: number[]): MockTotal {
  const scored = parts.flatMap((p) => (results[p] ? [results[p]] : []));
  const attitudes = scored.flatMap((r) => (r.attitude ? [r.attitude.score] : []));
  const attitude = attitudes.length ? Math.round(attitudes.reduce((a, b) => a + b, 0) / attitudes.length) : 0;
  const score = parts.reduce((sum, p) => sum + (results[p]?.official?.score ?? 0), 0) + attitude;
  const max = parts.reduce((sum, p) => sum + (results[p]?.official?.max ?? maxOfPart(p)), 0) + ATTITUDE_MAX;
  const complete = answered.every((p) => results[p]?.official);
  return { score, max, complete };
}

/** 二次の合格ラインの目安(CSE スコアで 512/850 ≒ 60%)。本番の採点とは換算が違うので参考値 */
export const PASS_PERCENT = 60;

export const passedByGuide = (t: MockTotal) => (t.score / t.max) * 100 >= PASS_PERCENT;
