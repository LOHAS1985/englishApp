import type { GrammarAnswerResult, GrammarQuestion } from "../api/client";
import type { Tally } from "./sessionTally";

/**
 * 解答の途中で教科書などの別画面へ移ったとき、戻ってきたら同じ問題から続けるための一時保存。
 * 教科書へのリンクを押した時点でだけ保存し、sessionStorage に置く(タブを閉じれば消える)。
 * 次の問題へ進む・終了する・ホームを開くと消す(古い問題を急に出さないため)。
 */
export interface QuizSnapshot {
  /** 問題画面の種類と条件(?review=1 や ?level= が違えば使わない) */
  key: string;
  question: GrammarQuestion;
  /** 画面に出していた選択肢の並び(label は表示用の記号、original は採点に送る元の記号) */
  choices: { label: string; text: string; original: string }[];
  count: number;
  tally: Tally;
  selected: string | null;
  result: GrammarAnswerResult | null;
  savedAt: number;
}

const STORAGE_KEY = "englishApp.quizResume";
export const QUIZ_RESUME_MAX_AGE_MS = 30 * 60 * 1000;

export function saveQuizSnapshot(snapshot: QuizSnapshot) {
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot));
  } catch {
    // 保存できなくても、続きから戻れないだけ
  }
}

/** 同じ key の保存があれば返す(30分より古い・壊れているときは null) */
export function loadQuizSnapshot(key: string, now = Date.now()): QuizSnapshot | null {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const s = JSON.parse(raw) as Partial<QuizSnapshot> | null;
    if (!s || s.key !== key || typeof s.savedAt !== "number" || now - s.savedAt > QUIZ_RESUME_MAX_AGE_MS) return null;
    if (!s.question || !Array.isArray(s.choices) || !s.tally || typeof s.count !== "number") return null;
    return s as QuizSnapshot;
  } catch {
    return null;
  }
}

export function clearQuizSnapshot() {
  try {
    sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    // 無視
  }
}
