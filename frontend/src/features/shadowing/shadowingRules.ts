import type { DictationSentence } from "../../api/dictation";
import type { Graded } from "../dictation/dictationGrade";

/** 全体の語のこの割合以上が合えば「言えた」として数える(音声認識の聞き違いを少し許す。バックエンドの ShadowingService.PASS_RATE と同じ) */
export const PASS_RATE = 0.8;

export const isPassed = (g: Pick<Graded, "correctWords" | "totalWords">) =>
  g.totalWords > 0 && g.correctWords >= g.totalWords * PASS_RATE;

const MIN_RECORD_SECONDS = 15;
/** 録音の上限。バックエンドが受け付ける録音の大きさ(約30秒)に収める */
const MAX_RECORD_SECONDS = 30;

/** 録音できる長さ。原音の長さの2倍に余裕を足し、15〜30秒に収める(話し終えたら手で止められる) */
export function maxRecordSeconds(sentence: Pick<DictationSentence, "start" | "end">): number {
  const length = Math.max(0, sentence.end - sentence.start);
  return Math.min(MAX_RECORD_SECONDS, Math.max(MIN_RECORD_SECONDS, Math.ceil(length * 2) + 8));
}

/** AI の点(0〜4)の言い方 */
export function feedbackLabel(score: number): string {
  if (score >= 4) return "原音に近く自然です";
  if (score === 3) return "ほぼ聞き取れます";
  if (score === 2) return "通じますが、不自然なところがあります";
  if (score === 1) return "聞き取りにくいところがあります";
  return "ほとんど聞き取れません";
}
