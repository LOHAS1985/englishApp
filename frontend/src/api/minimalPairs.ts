/** 聞き分け(音が似た2語)。client.ts から再エクスポートしているので、呼び出し側の import は変えなくてよい */
import { isChunkLoadError, reloadForStaleChunk } from "../shared/staleChunk";
import { enqueueAnswer, historyRows, refreshHistory } from "./outbox";
import { attemptsFromRows } from "./picker";

// ペアは画面に同梱している(src/generated/minimalPairs.json。MinimalPairExportTests が書き出す)。音声は public/minimal-pairs/。

export interface MinimalPair {
  id: string;
  /** 音の違い(例: l / r) */
  category: string;
  a: string;
  /** a の発音記号(米音) */
  ipaA: string;
  b: string;
  ipaB: string;
  /** 違いの出し方の説明 */
  tipJa: string;
  exampleA: string;
  exampleAJa: string;
  exampleB: string;
  exampleBJa: string;
}

/** 読み上げた側・選んだ側。a はペアの1つ目の語、b は2つ目の語 */
export type PairSide = "a" | "b";

const loaders = import.meta.glob<MinimalPair[]>("../generated/minimalPairs.json", { import: "default" });

/** 同梱のペアを読む。デプロイ後の古い画面で取れなかったときは、1回だけ読み込み直す */
export async function loadMinimalPairs(): Promise<MinimalPair[]> {
  const loader = loaders["../generated/minimalPairs.json"];
  if (!loader) throw new Error("聞き分けの問題が見つかりません");
  // 別の端末で解いた分も出し直しに反映できるよう、履歴を裏で取り直す(出題は待たない)
  void refreshHistory("minimal-pairs");
  try {
    return await loader();
  } catch (e) {
    if (isChunkLoadError(e)) reloadForStaleChunk();
    throw e;
  }
}

/** 解答を記録する。採点は画面で済ませているので、記録は送信待ちの列に入れて裏で送る(サーバーも同じ規則で採点し直す) */
export function recordMinimalPair(pairId: string, spoken: PairSide, answer: PairSide, durationSeconds: number) {
  enqueueAnswer("minimal-pairs", "/api/minimal-pairs/answer", { pairId, spoken, answer, durationSeconds }, [
    { itemId: pairId, questionNo: 1, correct: spoken === answer },
  ]);
}

/** 出し直しの判定に使う解答(新しい順)。ペア単位で、読み上げた側は区別しない */
export const minimalPairAttempts = () => attemptsFromRows(historyRows("minimal-pairs"));
