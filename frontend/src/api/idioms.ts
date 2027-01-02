/** イディオムの一覧。client.ts から再エクスポートしているので、呼び出し側の import は変えなくてよい */
import { isChunkLoadError, reloadForStaleChunk } from "../shared/staleChunk";
import { fetchHistory } from "./common";
import { getJson, jsonBody, postJson, send } from "./http";
import { enqueueAnswer } from "./outbox";

// 一覧は画面に同梱している(src/generated/idioms.json。IdiomExportTests が書き出す)。4択の練習は語彙問題で行い、穴埋めは例文の **…** を空欄にする。

export interface Idiom {
  id: string;
  phrase: string;
  meaningJa: string;
  /** 例文。穴埋めの空欄にする部分(活用した語句)を **…** で囲んでいる */
  example: string;
  exampleJa: string;
  /** ビジネス / 句動詞 / 慣用句 / 口語・比喩 */
  category: string;
  /** TOEIC / 英検準1級 / 物語・会話 */
  level: string;
  /** 水準(単語帳と同じ。1=600点・2=730点・3=860点・4=930点/英検準1級) */
  difficulty: number;
}

const loaders = import.meta.glob<Idiom[]>("../generated/idioms.json", { import: "default" });

/** 同梱のイディオム一覧を読む。デプロイ後の古い画面で取れなかったときは、1回だけ読み込み直す */
export async function loadIdioms(): Promise<Idiom[]> {
  const loader = loaders["../generated/idioms.json"];
  if (!loader) throw new Error("イディオムの一覧が見つかりません");
  try {
    return await loader();
  } catch (e) {
    if (isChunkLoadError(e)) reloadForStaleChunk();
    throw e;
  }
}

/**
 * 穴埋めの解答を記録する。採点は画面で済ませているので、記録は送信待ちの列に入れて裏で送る
 * (サーバーが停止中でも待たせない。サーバーも同じ規則で採点し直して学習ログに残す)。
 * 出題の選び方に使う解答履歴は持たないので、rows は空
 */
export function recordIdiomFill(idiomId: string, answer: string, durationSeconds: number) {
  enqueueAnswer("vocab", "/api/idioms/fill/answer", { idiomId, answer, durationSeconds }, []);
}

/** 4択(日本語訳を選ぶ)の解答を記録する。answer は選んだ訳を持つイディオムの ID。送り方は穴埋めと同じ */
export function recordIdiomChoice(idiomId: string, answer: string, durationSeconds: number) {
  enqueueAnswer("vocab", "/api/idioms/choice/answer", { idiomId, answer, durationSeconds }, []);
}

/** 追加候補(英語だけ)。夜間の作業が確かめて一覧に足す */
export interface IdiomCandidate {
  id: number;
  phrase: string;
  status: "PENDING" | "ADDED" | "REJECTED";
  note: string | null;
}

export const fetchIdiomCandidates = () => getJson<IdiomCandidate[]>("/api/idiom-candidates", "追加候補の取得に失敗しました");

export const addIdiomCandidate = (phrase: string) =>
  postJson<IdiomCandidate>("/api/idiom-candidates", { phrase }, "候補の追加に失敗しました");

export async function deleteIdiomCandidate(id: number) {
  await send(`/api/idiom-candidates/${id}`, "削除に失敗しました", { method: "DELETE" });
}

export type IdiomColor = "NONE" | "RED" | "YELLOW" | "BLUE";

/** イディオムの色と復習の状態(サーバーに行があるイディオムだけ。無いものは無色・未出題) */
export interface IdiomProgress {
  idiomId: string;
  color: IdiomColor;
  timesAsked: number;
  timesCorrect: number;
  /** 復習の段階。まだ一度も出していなければ null */
  reviewStage: number | null;
  /** 次の復習日(yyyy-MM-dd) */
  nextDueDate: string | null;
  lastAskedAt: string | null;
  /** 重要語句に指定したか(古いサーバーの応答には無い) */
  important?: boolean;
}

/** イディオムの最近の解答(新しい順。学習ログから引く) */
export interface IdiomHistoryItem {
  idiomId: string;
  phrase: string;
  correct: boolean;
  createdAt: string;
}

export const fetchIdiomHistory = () => fetchHistory<IdiomHistoryItem>("idioms", "履歴の取得に失敗しました");

export function fetchIdiomProgress() {
  return getJson<IdiomProgress[]>("/api/idioms/progress", "イディオムの色の取得に失敗しました");
}

/** 重要語句の指定・解除。色と同じく裏の通信として扱う */
export function setIdiomImportant(idiomId: string, important: boolean) {
  return getJson<IdiomProgress>(
    `/api/idioms/${idiomId}/important`,
    "重要語句の変更に失敗しました",
    jsonBody("PUT", { important }),
    undefined,
    { background: true },
  );
}

export function setIdiomColor(idiomId: string, color: IdiomColor) {
  return getJson<IdiomProgress>(
    `/api/idioms/${idiomId}/color`,
    "色の変更に失敗しました",
    jsonBody("PUT", { color }),
    undefined,
    // 画面は保存を待たずに色を変えるので、裏の通信として扱う(遅くても起動中の通知を出さない)
    { background: true },
  );
}
