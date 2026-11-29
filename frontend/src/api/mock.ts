/** TOEIC 模試の API。client.ts から再エクスポートしているので、呼び出し側の import は変えなくてよい */

import { fetchHistory } from "./common";
import { postJson } from "./http";

// TOEIC 模試(本番と同じ区切り・制限時間。採点はサーバーで行う)
interface MockQuestion {
  question: string;
  choices: string[];
}

export interface MockItem {
  /** 解答を送るときの区分(listening / reading / grammar) */
  feature: "listening" | "reading" | "grammar";
  id: string;
  type: string;
  title: string | null;
  passage: string | null;
  situation: string | null;
  graphic: string | null;
  questions: MockQuestion[];
}

export interface MockSection {
  skill: "listening" | "reading";
  minutes: number;
  items: MockItem[];
}

export interface MockExamView {
  sections: MockSection[];
}

export interface MockSectionScore {
  skill: "listening" | "reading";
  correct: number;
  total: number;
  /** 推定点(参考値。換算は仮のもの) */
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
}

export async function startMockExam() {
  return postJson<MockExamView>("/api/mock/start", {}, "模試の問題を用意できませんでした");
}

export async function submitMockExam(sections: MockSubmitSection[]) {
  return postJson<MockResult>("/api/mock/submit", { sections }, "模試の採点に失敗しました");
}

export const fetchMockHistory = () => fetchHistory<MockHistoryItem>("mock", "模試の履歴の取得に失敗しました");
