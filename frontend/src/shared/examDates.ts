/** 試験日(ホームの「試験までの日数」とマイページの設定で使う)。端末ごとにブラウザへ保存する。日付は日本時間の YYYY-MM-DD */
export interface ExamDates {
  toeic: string;
  eikenFirst: string;
  eikenSecond: string;
}

/**
 * 既定の試験日(利用者の受験予定。2026-12-06)。
 * TOEIC はオンライン受験 2027-01-31、英検は 2027年 第1回の一次(本会場)2027-05-30、二次(本会場A日程)2027-07-04
 */
export const DEFAULT_EXAM_DATES: ExamDates = {
  toeic: "2027-01-31",
  eikenFirst: "2027-05-30",
  eikenSecond: "2027-07-04",
};

const DAY_MS = 24 * 60 * 60 * 1000;
const toDay = (date: string) => Math.round(Date.parse(`${date}T00:00:00Z`) / DAY_MS);

/** 日本時間の今日 */
export function jstToday(now: number = Date.now()): string {
  return new Date(now + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

/** a から b までの日数(b が後なら正) */
export function daysBetween(a: string, b: string): number {
  return toDay(b) - toDay(a);
}

const DATES_KEY = "englishApp.examDates";

const isDate = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));

export function loadExamDates(): ExamDates {
  try {
    const raw = localStorage.getItem(DATES_KEY);
    if (!raw) return DEFAULT_EXAM_DATES;
    const saved = JSON.parse(raw) as Partial<ExamDates>;
    return {
      toeic: isDate(saved.toeic) ? saved.toeic : DEFAULT_EXAM_DATES.toeic,
      eikenFirst: isDate(saved.eikenFirst) ? saved.eikenFirst : DEFAULT_EXAM_DATES.eikenFirst,
      eikenSecond: isDate(saved.eikenSecond) ? saved.eikenSecond : DEFAULT_EXAM_DATES.eikenSecond,
    };
  } catch {
    return DEFAULT_EXAM_DATES;
  }
}

/** null を渡すと保存を消し、既定の日付に戻す */
export function saveExamDates(dates: ExamDates | null) {
  try {
    if (dates) localStorage.setItem(DATES_KEY, JSON.stringify(dates));
    else localStorage.removeItem(DATES_KEY);
  } catch {
    // 保存できなくても、この画面の間は使える
  }
}
