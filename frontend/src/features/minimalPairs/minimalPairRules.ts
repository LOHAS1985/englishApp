import type { MinimalPair, PairSide } from "../../api/client";

/** 出題する1問。ペアのうち、どちらの語を読み上げるか(spoken)を決めて、選択肢の並びも決める */
export interface PairQuestion {
  pair: MinimalPair;
  spoken: PairSide;
  /** 画面に出す選択肢の並び(左から)。正解の位置が毎回同じにならないよう入れ替える */
  order: [PairSide, PairSide];
}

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
