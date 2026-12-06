import type { Exam } from "./exams";

/** 同梱の問題集の問題数。vite.config.ts が、ビルドの時点で数えて埋め込む */
export interface QuestionCounts {
  grammar: number;
  vocab: number;
  idioms: number;
  /** 形式(type)ごとの設問の数 */
  listening: Record<string, number>;
  reading: Record<string, number>;
}

declare const __QUESTION_COUNTS__: QuestionCounts;

export const QUESTION_COUNTS: QuestionCounts = __QUESTION_COUNTS__;

const sum = (counts: Record<string, number>, prefix: string) =>
  Object.entries(counts)
    .filter(([type]) => type.startsWith(prefix))
    .reduce((n, [, count]) => n + count, 0);

/** 試験ごとのリスニングとリーディングの問題数。TOEIC の Part 5 は文法、英検の大問1は語彙の問題集 */
export function examQuestionCounts(exam: Exam, counts: QuestionCounts = QUESTION_COUNTS) {
  return exam === "toeic"
    ? {
        listening: sum(counts.listening, "toeic-"),
        reading: counts.grammar + sum(counts.reading, "toeic-"),
      }
    : {
        listening: sum(counts.listening, "eiken-"),
        reading: counts.vocab + sum(counts.reading, "eiken-"),
      };
}

/** ホームの試験のカードに出す、問題数の要約 */
export function examSummary(exam: Exam, counts: QuestionCounts = QUESTION_COUNTS): string {
  const c = examQuestionCounts(exam, counts);
  return `リスニング ${c.listening.toLocaleString("ja-JP")}問・リーディング ${c.reading.toLocaleString("ja-JP")}問`;
}
