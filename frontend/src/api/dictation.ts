/** ディクテーション(1文ずつの書き取り)。client.ts から再エクスポートしているので、呼び出し側の import は変えなくてよい */
import { isChunkLoadError, reloadForStaleChunk } from "../shared/staleChunk";
import { getJson } from "./http";
import { enqueueAnswer, historyRows, refreshHistory } from "./outbox";
import { setAttemptsFromSentences } from "./picker";

// 文と音声の区間は画面に同梱している(src/generated/dictation.json。DictationExportTests が書き出す)。
// 音声はリスニングの事前生成音声(GitHub Releases の <セットID>.mp3)をそのまま使い、区間だけを再生する。

export interface DictationSentence {
  text: string;
  /** 音声の中での開始・終了(秒) */
  start: number;
  end: number;
  /** 日本語訳(セット全体の訳を文に割り当てたもの。バックエンドの DictationTranslations)。無ければ null */
  ja?: string | null;
}

export interface DictationSet {
  setId: string;
  /** リスニングの形式(toeic-part3 など) */
  type: string;
  difficulty: number | null;
  title: string | null;
  sentences: DictationSentence[];
  /** 採点しない語(人名・会社名・地名など、つづりを聞き取れない固有名詞。小文字。バックエンドの DictationNames が決める) */
  names?: string[];
}

export interface DictationHistoryItem {
  setId: string;
  sentenceIndex: number;
  expected: string;
  typed: string;
  correctWords: number;
  totalWords: number;
  plays: number;
  answeredAt: string;
}

const loaders = import.meta.glob<DictationSet[]>("../generated/dictation.json", { import: "default" });

/** 同梱のセットを読む(大きいので、この画面を開いたときに初めて読む)。デプロイ後の古い画面で取れなかったときは、1回だけ読み込み直す */
export async function loadDictationSets(history?: "dictation" | "shadowing"): Promise<DictationSet[]> {
  // 別の端末で解いた分も出し直しに反映できるよう、履歴を裏で取り直す(出題は待たない)
  if (history) void refreshHistory(history);
  const loader = loaders["../generated/dictation.json"];
  if (!loader) throw new Error("ディクテーションの問題が見つかりません");
  try {
    return await loader();
  } catch (e) {
    if (isChunkLoadError(e)) reloadForStaleChunk();
    throw e;
  }
}

/** 1文の解答を記録する。採点は画面で済ませているので、送信待ちの列に入れて裏で送る(サーバーも同じ規則で採点し直す) */
export function recordDictation(
  setId: string,
  sentenceIndex: number,
  typed: string,
  plays: number,
  durationSeconds: number,
  correct: boolean,
) {
  enqueueAnswer("dictation", "/api/dictation/answer", { setId, sentenceIndex, typed, plays, durationSeconds }, [
    { itemId: `${setId}:${sentenceIndex}`, questionNo: 1, correct },
  ]);
}

/** 出し直しの判定に使う、セットごとの解答(新しい順) */
export const dictationAttempts = () => setAttemptsFromSentences(historyRows("dictation"));

/** 最近の解答(新しい順・最大100件)。聞き取れなかった語の一覧に使う */
export function fetchDictationHistory(): Promise<DictationHistoryItem[]> {
  return getJson<DictationHistoryItem[]>("/api/dictation/history", "ディクテーションの記録を取得できませんでした");
}
