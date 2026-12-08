/** 読書(物語)の API。client.ts から再エクスポートしているので、呼び出し側の import は変えなくてよい */
import { getJson, jsonBody } from "./http";
import { isChunkLoadError, reloadForStaleChunk } from "../shared/staleChunk";

// 物語の本文・日本語訳・設問は画面に同梱している(src/generated/stories。StoryExportTests が書き出す)。
// 画面は本文をすぐ出し、設問の採点もその場で行う。サーバーには、しおりと理解確認の記録だけを送る。

export interface StoryPartSummary {
  no: number;
  words: number;
  paragraphs: number;
}

/** 一覧に出す物語の情報 */
export interface StorySummary {
  id: string;
  title: string;
  titleJa: string;
  author: string;
  year: number | null;
  /** ジャンルの id(src/features/stories/storyGenres.ts)。一覧の分類に使う */
  genre: string;
  parts: StoryPartSummary[];
}

export interface StoryParagraph {
  en: string;
  ja: string;
}

export interface StoryQuestion {
  question: string;
  choices: string[];
  /** 正解の記号(A〜D)。画面で採点するので同梱している */
  answer: string;
  explanation: string;
}

export interface StoryPart {
  no: number;
  paragraphs: StoryParagraph[];
  questions: StoryQuestion[];
}

export interface Story extends Omit<StorySummary, "parts"> {
  parts: StoryPart[];
}

/** 物語ごとの読み進み(しおりと読み終えた話)。サーバーに持つので、端末をまたいで続きから読める */
export interface StoryProgress {
  storyId: string;
  /** しおりの位置(何話の何番目の段落。段落は 0 から) */
  bookmarkPart: number;
  bookmarkParagraph: number;
  completedParts: number[];
  updatedAt: string;
}

interface StoryQuestionResult {
  correct: boolean;
  selected: string;
  answer: string;
  explanation: string;
}

export interface StoryCompleteResult {
  score: number;
  total: number;
  results: StoryQuestionResult[];
  nextPartNo: number | null;
}

const indexLoader = import.meta.glob<StorySummary[]>("../generated/stories/index.json", { import: "default" });
const storyLoaders = import.meta.glob<Story>("../generated/stories/st*.json", { import: "default" });

/** 同梱の物語を読む。デプロイ後の古い画面で取れなかったときは、1回だけ読み込み直す */
async function load<T>(loader: (() => Promise<T>) | undefined, missing: string): Promise<T> {
  if (!loader) throw new Error(missing);
  try {
    return await loader();
  } catch (e) {
    if (isChunkLoadError(e)) reloadForStaleChunk();
    throw e;
  }
}

export function loadStoryIndex(): Promise<StorySummary[]> {
  return load(indexLoader["../generated/stories/index.json"], "物語の一覧が見つかりません");
}

export function loadStory(id: string): Promise<Story> {
  return load(storyLoaders[`../generated/stories/${id}.json`], "物語が見つかりません");
}

const CACHE_KEY = "englishApp.storyProgress";

/** 最後に取得した読み進み(ブラウザに保存)。サーバーの応答を待たずに続きの位置を出すために使う */
export function cachedStoryProgress(): StoryProgress[] {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    const value: unknown = raw ? JSON.parse(raw) : null;
    return Array.isArray(value) ? (value as StoryProgress[]) : [];
  } catch {
    return [];
  }
}

export function saveStoryProgressCache(progress: StoryProgress[]) {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(progress));
  } catch {
    // 保存できなくても、サーバーの値で動く
  }
}

/** 読み進みをサーバーから取り、保存済みの値を置き換える */
export async function fetchStoryProgress(): Promise<StoryProgress[]> {
  const progress = await getJson<StoryProgress[]>("/api/stories/progress", "読み進みの取得に失敗しました");
  saveStoryProgressCache(progress);
  return progress;
}

export async function saveStoryBookmark(storyId: string, partNo: number, paragraphNo: number) {
  return getJson<StoryProgress>(
    `/api/stories/${storyId}/bookmark`,
    "しおりを保存できませんでした",
    jsonBody("PUT", { partNo, paragraphNo }),
  );
}

/**
 * 話の理解確認の解答を送り、記録・読了・しおりの更新を行う。
 * clientRequestId を付けるので、同じ内容を送り直しても記録は二重にならない
 */
export async function completeStoryPart(
  storyId: string,
  partNo: number,
  answers: string[],
  durationSeconds: number,
  clientRequestId: string,
) {
  return getJson<StoryCompleteResult>(
    `/api/stories/${storyId}/parts/${partNo}/complete`,
    "記録を保存できませんでした",
    jsonBody("POST", { answers, durationSeconds, clientRequestId }),
  );
}
