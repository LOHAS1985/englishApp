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

export interface PartCount {
  label: string;
  count: number;
}

/** 試験ごとの、リスニングとリーディングのパート別の問題数(画面の順) */
export function examBreakdown(exam: Exam, counts: QuestionCounts = QUESTION_COUNTS) {
  const l = counts.listening;
  const r = counts.reading;
  return exam === "toeic"
    ? {
        listening: [
          { label: "Part 1 写真描写", count: l["toeic-part1"] ?? 0 },
          { label: "Part 2 応答", count: l["toeic-part2"] ?? 0 },
          { label: "Part 3 会話", count: l["toeic-part3"] ?? 0 },
          { label: "Part 4 説明文", count: l["toeic-part4"] ?? 0 },
        ],
        reading: [
          { label: "Part 5 短文穴埋め", count: counts.grammar },
          { label: "Part 6 長文穴埋め", count: r["toeic-part6"] ?? 0 },
          { label: "Part 7 読解", count: r["toeic-part7"] ?? 0 },
        ],
      }
    : {
        listening: [
          { label: "Part 1 会話", count: l["eiken-part1"] ?? 0 },
          { label: "Part 2 説明文", count: l["eiken-part2"] ?? 0 },
          { label: "Part 3 Real-Life", count: l["eiken-part3"] ?? 0 },
        ],
        reading: [
          { label: "大問1 語彙", count: counts.vocab },
          { label: "大問2 空所補充", count: r["eiken-cloze"] ?? 0 },
          { label: "大問3 内容一致", count: r["eiken-long"] ?? 0 },
        ],
      };
}

/** 2つの試験の問題数の合計(ライティング・スピーキングは数えない) */
export function totalQuestions(counts: QuestionCounts = QUESTION_COUNTS): number {
  return (["toeic", "eiken"] as const).reduce((n, exam) => {
    const c = examQuestionCounts(exam, counts);
    return n + c.listening + c.reading;
  }, 0);
}
