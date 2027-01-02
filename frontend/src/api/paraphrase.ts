/** 言い換えドリル。client.ts から再エクスポートしているので、呼び出し側の import は変えなくてよい */
import { isChunkLoadError, reloadForStaleChunk } from "../shared/staleChunk";
import { enqueueAnswer, historyRows, refreshHistory } from "./outbox";
import { attemptsFromRows } from "./picker";

// 問題は画面に同梱している(src/generated/paraphrase.json。ParaphraseExportTests が書き出す)。

/** word = 下線の表現に最も近い意味を選ぶ、sentence = 同じ内容を表す文を選ぶ */
export type ParaphraseKind = "word" | "sentence";

export interface ParaphraseQuestion {
  id: string;
  kind: ParaphraseKind;
  difficulty: number | null;
  sentence: string;
  /** kind が word のとき、sentence の中で下線を引く語句(1回だけ現れる)。sentence のときは null */
  target: string | null;
  choices: { label: string; text: string }[];
  /** 正解の記号(A〜D) */
  answer: string;
  explanation: string;
  translation: string;
}

const loaders = import.meta.glob<ParaphraseQuestion[]>("../generated/paraphrase.json", { import: "default" });

/** 同梱の問題を読む。デプロイ後の古い画面で取れなかったときは、1回だけ読み込み直す */
export async function loadParaphraseQuestions(): Promise<ParaphraseQuestion[]> {
  const loader = loaders["../generated/paraphrase.json"];
  if (!loader) throw new Error("言い換えの問題が見つかりません");
  // 別の端末で解いた分も出し直しに反映できるよう、履歴を裏で取り直す(出題は待たない)
  void refreshHistory("paraphrase");
  try {
    return await loader();
  } catch (e) {
    if (isChunkLoadError(e)) reloadForStaleChunk();
    throw e;
  }
}

/** 解答を記録する。採点は画面で済ませているので、記録は送信待ちの列に入れて裏で送る(サーバーも同じ規則で採点し直す) */
export function recordParaphrase(questionId: string, answer: string, durationSeconds: number, correct: boolean) {
  enqueueAnswer("paraphrase", "/api/paraphrase/answer", { questionId, answer, durationSeconds }, [
    { itemId: questionId, questionNo: 1, correct },
  ]);
}

/** 出し直しの判定に使う解答(新しい順) */
export const paraphraseAttempts = () => attemptsFromRows(historyRows("paraphrase"));
