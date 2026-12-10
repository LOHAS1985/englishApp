import type { MinimalPair, PairSide } from "../../api/client";

/** 出題する1問。ペアのうち、どちらの語を読み上げるか(spoken)を決めて、選択肢の並びも決める */
export interface PairQuestion {
  pair: MinimalPair;
  spoken: PairSide;
  /** 画面に出す選択肢の並び(左から)。正解の位置が毎回同じにならないよう入れ替える */
  order: [PairSide, PairSide];
}

/** 間違えたペアを、このあと何問目に出し直すか */
export const RETRY_AFTER = 4;

/** 乱数。テストで差し替えられるよう、引数で受ける */
export type Random = () => number;

export const wordOf = (pair: MinimalPair, side: PairSide) => (side === "a" ? pair.a : pair.b);
export const ipaOf = (pair: MinimalPair, side: PairSide) => (side === "a" ? pair.ipaA : pair.ipaB);
export const exampleOf = (pair: MinimalPair, side: PairSide) => (side === "a" ? pair.exampleA : pair.exampleB);
export const exampleJaOf = (pair: MinimalPair, side: PairSide) => (side === "a" ? pair.exampleAJa : pair.exampleBJa);
export const otherSide = (side: PairSide): PairSide => (side === "a" ? "b" : "a");

/** 音声ファイルの URL(public/minimal-pairs/<ID>-a.mp3。scripts/audio/minimal-pairs.py で作る) */
export function audioUrl(pairId: string, side: PairSide, base: string = import.meta.env.BASE_URL): string {
  return `${base}minimal-pairs/${pairId}-${side}.mp3`;
}

/** ペアから1問を作る。読み上げる語と選択肢の並びを、乱数で決める */
export function buildQuestion(pair: MinimalPair, random: Random = Math.random): PairQuestion {
  const spoken: PairSide = random() < 0.5 ? "a" : "b";
  const order: [PairSide, PairSide] = random() < 0.5 ? ["a", "b"] : ["b", "a"];
  return { pair, spoken, order };
}

/**
 * 次に出すペアを選ぶ。出し直しの予約(間違えたペア)が出番なら、それを先に出す。
 * なければ、まだ出していないペアから無作為に選ぶ(出し切ったら null)。
 * @param questionNo これから出す問題が何問目か(1 始まり)
 * @param retries 出し直しの予約。pairId と、何問目から出してよいか
 */
export function pickPair(
  pairs: readonly MinimalPair[],
  seen: ReadonlySet<string>,
  retries: readonly { pairId: string; dueNo: number }[],
  questionNo: number,
  random: Random = Math.random,
): MinimalPair | null {
  const due = retries.find((r) => r.dueNo <= questionNo);
  if (due) {
    const retry = pairs.find((p) => p.id === due.pairId);
    if (retry) return retry;
  }
  const unseen = pairs.filter((p) => !seen.has(p.id));
  if (unseen.length === 0) return null;
  return unseen[Math.floor(random() * unseen.length)];
}
