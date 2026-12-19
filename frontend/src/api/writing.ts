/** ライティング(意見論述・要約)の API。client.ts から再エクスポートしているので、呼び出し側の import は変えなくてよい */

import { excludeParam, fetchHistory } from "./common";
import { getJson, postJson } from "./http";

export type WritingType = "opinion" | "summary";

export interface WritingQuestion {
  id: string;
  type: WritingType;
  prompt: string;
  topic: string;
  points: string[];
  passage: string | null;
  minWords: number;
  maxWords: number;
  /** 話題(社会・政治、環境・エネルギーなど) */
  theme: string | null;
}

/** @param resumeId 下書きを復元するとき、前回のお題をそのまま出し直す */
export async function fetchWritingQuestion(type: WritingType, exclude?: string | null, resumeId?: string) {
  const resume = resumeId ? `&resumeId=${encodeURIComponent(resumeId)}` : "";
  return getJson<WritingQuestion>(
    `/api/writing/question?type=${type}&${excludeParam(exclude)}${resume}`,
    "お題の取得に失敗しました",
  );
}

export interface CriterionScore {
  score: number;
  feedback: string;
}

export interface ScoreResult {
  content: CriterionScore;
  structure: CriterionScore;
  vocabulary: CriterionScore;
  grammar: CriterionScore;
  total: number;
}

export async function scoreWritingAnswer(
  questionId: string,
  answer: string,
  durationSeconds?: number,
) {
  return postJson<ScoreResult>(
    "/api/writing/score",
    { questionId, answer, durationSeconds },
    "採点に失敗しました",
    // AI の採点は数十秒かかることがあり、画面が「採点中」を出すので、起動中の通知は出さない
    { background: true },
  );
}

export interface WritingHistoryItem {
  id: number;
  topic: string;
  points: string[];
  answer: string;
  wordCount: number;
  contentScore: number;
  contentFeedback: string;
  structureScore: number;
  structureFeedback: string;
  vocabularyScore: number;
  vocabularyFeedback: string;
  grammarScore: number;
  grammarFeedback: string;
  totalScore: number;
  createdAt: string;
}

export const fetchWritingHistory = () => fetchHistory<WritingHistoryItem>("writing", "履歴の取得に失敗しました");
