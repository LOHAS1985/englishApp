import type { Exam } from "./exams";

/** 同梱の問題集の問題数。vite.config.ts が、ビルドの時点で数えて埋め込む */
export interface QuestionCounts {
  grammar: number;
  vocab: number;
  idioms: number;
  /** 形式(type)ごとの設問の数 */
  listening: Record<string, number>;
  reading: Record<string, number>;
  /** 形式(type)ごとのセットの数。1つの本文・音声に複数の設問が付くまとまり */
  listeningSets: Record<string, number>;
  readingSets: Record<string, number>;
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
  /** 設問(解答する1問ずつ)の数 */
  count: number;
  /** セットの数。文法・語彙は1問が1つの単位でセットが無いので null */
  sets: number | null;
}

/** 試験ごとの、リスニングとリーディングのパート別の問題数・セット数(画面の順) */
export function examBreakdown(exam: Exam, counts: QuestionCounts = QUESTION_COUNTS) {
  const listen = (label: string, type: string): PartCount => ({
    label,
    count: counts.listening[type] ?? 0,
    sets: counts.listeningSets[type] ?? 0,
  });
  const read = (label: string, type: string): PartCount => ({
    label,
    count: counts.reading[type] ?? 0,
    sets: counts.readingSets[type] ?? 0,
  });
  return exam === "toeic"
    ? {
        listening: [
          listen("Part 1 写真描写", "toeic-part1"),
          listen("Part 2 応答", "toeic-part2"),
          listen("Part 3 会話", "toeic-part3"),
          listen("Part 4 説明文", "toeic-part4"),
        ],
        reading: [
          { label: "Part 5 短文穴埋め", count: counts.grammar, sets: null },
          read("Part 6 長文穴埋め", "toeic-part6"),
          read("Part 7 読解", "toeic-part7"),
        ],
      }
    : {
        listening: [listen("Part 1 会話", "eiken-part1"), listen("Part 2 説明文", "eiken-part2"), listen("Part 3 Real-Life", "eiken-part3")],
        reading: [
          { label: "大問1 語彙", count: counts.vocab, sets: null },
          read("大問2 空所補充", "eiken-cloze"),
          read("大問3 内容一致", "eiken-long"),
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
