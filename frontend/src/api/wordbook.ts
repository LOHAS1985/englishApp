/** 単語帳の API(色・出題・登録・統計)。client.ts から再エクスポートしているので、呼び出し側の import は変えなくてよい */

import { fetchHistory } from "./common";
import { getJson, jsonBody, postJson, send, type SendOptions } from "./http";

// 単語帳(英単語の色・出題・登録)。色は利用者が手動で付け、出題の頻度に使う
export type WordbookColor = "NONE" | "BLUE" | "YELLOW" | "RED";

export interface WordbookWord {
  id: number;
  word: string;
  meaningJa: string | null;
  exampleEn: string | null;
  exampleAnswer: string | null;
  exampleJa: string | null;
  source: "BUNDLED" | "READING" | "MANUAL";
  color: WordbookColor;
  translationStatus: "PENDING" | "DONE" | "FAILED";
  createdAt: string;
  /** 出題した回数と、そのうち正解した回数 */
  timesAsked: number;
  timesCorrect: number;
  /** 次の復習日(YYYY-MM-DD)。まだ一度も出していない語は null */
  nextDueDate: string | null;
  /** 品詞ごとの主な意味(同梱語にある語だけ。古いサーバーの応答には無い) */
  senses?: WordbookSense[];
  /** 水準(同梱語だけ。1=600点・2=730点・3=860点・4=930点。登録した語・古いサーバーの応答では null か無し) */
  level?: number | null;
  /** 重要語句に指定したか(古いサーバーの応答には無い) */
  important?: boolean;
}

/** 品詞(動詞・名詞・形容詞・副詞)ごとの主な意味 */
export interface WordbookSense {
  pos: string;
  meaningJa: string;
}

export interface WordbookSummary {
  total: number;
  none: number;
  blue: number;
  yellow: number;
  red: number;
  pendingTranslation: number;
  /** 今日復習する語(復習日が来た語)と、まだ一度も出していない語(どちらも出題できる語だけ) */
  due: number;
  unseen: number;
  /** 重要語句に指定した語数(古いサーバーの応答には無い) */
  important?: number;
}

interface WordbookAddResult {
  added: boolean;
  word: WordbookWord;
}

export interface WordbookChoiceQuestion {
  wordId: number;
  word: string;
  choices: string[];
  /** 水準(1=600点〜4=930点)。登録した語で無ければ null */
  level: number | null;
  /** 正解の訳。選んだ瞬間に正誤を出すために使う(採点・記録はこれまでどおりサーバー)。古いサーバーでは無い */
  answer?: string;
}

export interface WordbookFillQuestion {
  wordId: number;
  /** 対象語を _____ にした英文 */
  sentence: string;
  translation: string;
  /** 答えの頭文字と文字数(例: a________ (9文字))。同義語のどれも入りそうな空欄でも、答えを1つに決められる */
  hint: string;
  /** 水準(1=600点〜4=930点)。登録した語で無ければ null */
  level: number | null;
}

export interface WordbookAnswerResult {
  correct: boolean;
  word: string;
  meaningJa: string | null;
  correctAnswer: string;
  exampleEn: string | null;
  exampleJa: string | null;
  /** 例文の中の出題語の形(強調して出す。古いサーバーの応答には無い) */
  exampleAnswer?: string | null;
  color: WordbookColor;
  /** 品詞ごとの主な意味。出題の意味のほかにも使い方があると分かるように出す */
  senses?: WordbookSense[];
  /** 重要語句に指定しているか(古いサーバーの応答には無い) */
  important?: boolean;
}

export interface WordbookHistoryItem {
  wordId: number;
  word: string;
  correct: boolean;
  createdAt: string;
}

/** 直近に出した語の ID を exclude で渡し、同じ語が続けて出ないようにする */
const wordbookQuizQuery = (ids: number[], importantOnly: boolean) =>
  [ids.length ? `exclude=${ids.join(",")}` : "", importantOnly ? "important=true" : ""].filter(Boolean).join("&");

export async function fetchWordbookSummary() {
  return getJson<WordbookSummary>("/api/wordbook/summary", "単語帳の取得に失敗しました");
}

export async function fetchWordbookWords(color?: WordbookColor, query?: string) {
  const params = new URLSearchParams();
  if (color) params.set("color", color);
  if (query) params.set("q", query);
  const qs = params.toString();
  return getJson<WordbookWord[]>(`/api/wordbook/words${qs ? `?${qs}` : ""}`, "単語一覧の取得に失敗しました");
}

/** 手動登録(読解から登録する場合は registerReadingWord を使う) */
export async function addWordbookWord(word: string) {
  return postJson<WordbookAddResult>("/api/wordbook/words", { word }, "登録に失敗しました");
}

/** 読解の本文から登録する。sentence は選んだ語を含む文、answer は本文中の選んだ語 */
export async function registerReadingWord(word: string, sentence: string) {
  return postJson<WordbookAddResult>(
    "/api/wordbook/words",
    { word, exampleEn: sentence, exampleAnswer: word },
    "登録に失敗しました",
  );
}

export async function setWordbookColor(id: number, color: WordbookColor) {
  // 画面は保存を待たずに色を変えるので、裏の通信として扱う(遅くても起動中の通知を出さない)
  return getJson<WordbookWord>(`/api/wordbook/words/${id}/color`, "色の変更に失敗しました", jsonBody("PUT", { color }), undefined, {
    background: true,
  });
}

/** 重要語句の指定を切り替える。色と同じく、画面は保存を待たずに表示を変える */
export async function setWordbookImportant(id: number, important: boolean) {
  return getJson<WordbookWord>(
    `/api/wordbook/words/${id}/important`,
    "重要語句の変更に失敗しました",
    jsonBody("PUT", { important }),
    undefined,
    { background: true },
  );
}

export async function setWordbookMeaning(id: number, meaningJa: string) {
  return getJson<WordbookWord>(`/api/wordbook/words/${id}`, "訳の変更に失敗しました", jsonBody("PUT", { meaningJa }));
}

/** 例文を直す。例文の訳を空にすると、翌日の調査で取り直す(取れるまで穴埋めには出さない) */
export async function setWordbookExample(id: number, exampleEn: string, exampleAnswer: string, exampleJa: string) {
  return getJson<WordbookWord>(
    `/api/wordbook/words/${id}/example`,
    "例文の変更に失敗しました",
    jsonBody("PUT", { exampleEn, exampleAnswer, exampleJa }),
  );
}

export async function deleteWordbookWord(id: number) {
  await send(`/api/wordbook/words/${id}`, "削除に失敗しました", { method: "DELETE" });
}

/** importantOnly は重要語句に指定した語だけから出す */
export async function fetchWordbookChoice(exclude: number[], options?: SendOptions, importantOnly = false) {
  return getJson<WordbookChoiceQuestion>(
    `/api/wordbook/quiz/choice?${wordbookQuizQuery(exclude, importantOnly)}`,
    "問題の取得に失敗しました",
    undefined,
    undefined,
    options,
  );
}

export async function submitWordbookChoice(wordId: number, selectedMeaning: string, durationSeconds: number) {
  return postJson<WordbookAnswerResult>(
    "/api/wordbook/quiz/choice/answer",
    { wordId, selectedMeaning, durationSeconds },
    "採点に失敗しました",
  );
}

/** importantOnly は重要語句に指定した語だけから出す */
export async function fetchWordbookFill(exclude: number[], options?: SendOptions, importantOnly = false) {
  return getJson<WordbookFillQuestion>(
    `/api/wordbook/quiz/fill?${wordbookQuizQuery(exclude, importantOnly)}`,
    "問題の取得に失敗しました",
    undefined,
    undefined,
    options,
  );
}

export async function submitWordbookFill(wordId: number, typed: string, durationSeconds: number) {
  return postJson<WordbookAnswerResult>(
    "/api/wordbook/quiz/fill/answer",
    { wordId, typed, durationSeconds },
    "採点に失敗しました",
  );
}

/** 単語帳の学習状況(出題できる語だけ)。習熟度は 未学習・学習中・定着 */
export interface WordbookStats {
  total: number;
  unseen: number;
  learning: number;
  mastered: number;
  /** 直近7日の解答数と、そのうち正解した数 */
  recentAsked: number;
  recentCorrect: number;
  /** 苦手な語(2回以上出して、正答率が低い順。最大10語) */
  weakest: { id: number; word: string; meaningJa: string | null; timesAsked: number; timesCorrect: number }[];
}

export async function fetchWordbookStats() {
  return getJson<WordbookStats>("/api/wordbook/stats", "単語帳の学習状況の取得に失敗しました");
}

export const fetchWordbookHistory = () => fetchHistory<WordbookHistoryItem>("wordbook", "履歴の取得に失敗しました");
