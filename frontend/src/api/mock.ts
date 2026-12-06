/** 模試(TOEIC・英検準1級)の API。client.ts から再エクスポートしているので、呼び出し側の import は変えなくてよい */

import { getJson, jsonBody } from "./http";

// 模試(本番と同じ区切り・制限時間。採点はサーバーで行う)
export type MockKind = "toeic" | "eiken";
interface MockQuestion {
  question: string;
  choices: string[];
}

export interface MockItem {
  /**
   * 解答を送るときの区分。vocab は英検の語彙(1問ずつの4択)、writing は英検のライティング
   * (title が題、要約の記事は passage、指示文とポイントは situation。questions は選択肢の無い1問で、答えは文章)
   */
  feature: "listening" | "reading" | "grammar" | "vocab" | "writing";
  id: string;
  type: string;
  title: string | null;
  passage: string | null;
  situation: string | null;
  graphic: string | null;
  /** TOEIC Part 1 の写真(それ以外は null。古いサーバーの応答には無い) */
  image?: { src: string; credit: string } | null;
  questions: MockQuestion[];
}

export interface MockSection {
  skill: "listening" | "reading";
  minutes: number;
  items: MockItem[];
}

export interface MockExamView {
  /** 古いサーバーの応答には無い(TOEIC として扱う) */
  exam?: MockKind;
  sections: MockSection[];
}

export interface MockSectionScore {
  skill: "listening" | "reading";
  correct: number;
  total: number;
  /** TOEIC は推定点(参考値。換算は仮のもの)。英検は正答率(%) */
  estimated: number;
  target: number;
  seconds: number;
}

export interface MockPartScore {
  type: string;
  correct: number;
  total: number;
}

export interface MockResult {
  id: number;
  listening: MockSectionScore;
  reading: MockSectionScore;
  estimatedTotal: number;
  targetTotal: number;
  parts: MockPartScore[];
  /** 古いサーバーの応答には無い(TOEIC として扱う) */
  exam?: MockKind;
  /** 英検のライティング(題ごと)。TOEIC は空 */
  writing?: MockWritingScore[];
}

/** 英検のライティング1題。scored が false なら、答案が採点できなかった(合計に入っていない) */
export interface MockWritingScore {
  type: string;
  title: string;
  score: number;
  max: number;
  scored: boolean;
  note: string | null;
}

interface MockSubmitItem {
  feature: MockItem["feature"];
  id: string;
  answers: string[];
}

export interface MockSubmitSection {
  skill: MockSection["skill"];
  durationSeconds: number;
  items: MockSubmitItem[];
}

export interface MockHistoryItem {
  id: number;
  listeningCorrect: number;
  listeningTotal: number;
  readingCorrect: number;
  readingTotal: number;
  listeningScore: number;
  readingScore: number;
  estimatedTotal: number;
  createdAt: string;
  exam?: MockKind;
  /** 英検のライティング2題の合計と満点。採点できなかった・TOEIC は null */
  writingScore?: number | null;
  writingMax?: number | null;
}

export async function startMockExam(exam: MockKind = "toeic") {
  return getJson<MockExamView>(`/api/mock/start?exam=${exam}`, "模試の問題を用意できませんでした", jsonBody("POST", {}));
}

/** 英検はライティングを AI が採点する(2題を同時に。最大90秒)ので、待ちの上限を150秒にする */
const EIKEN_SUBMIT_TIMEOUT_MS = 150_000;

export async function submitMockExam(sections: MockSubmitSection[], exam: MockKind = "toeic") {
  return getJson<MockResult>(
    "/api/mock/submit",
    "模試の採点に失敗しました",
    jsonBody("POST", { exam, sections }),
    exam === "eiken" ? EIKEN_SUBMIT_TIMEOUT_MS : undefined,
  );
}

export const fetchMockHistory = (exam: MockKind = "toeic") =>
  getJson<MockHistoryItem[]>(`/api/mock/history?exam=${exam}`, "模試の履歴の取得に失敗しました");
