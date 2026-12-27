/** 学習ログ・弱点・レベル・難易度の成績の API。client.ts から再エクスポートしているので、呼び出し側の import は変えなくてよい */

import { getJson, type SendOptions } from "./http";

// 学習ログの集計と復習(間隔反復)
/** 技能。story(物語・読書)は読解に入れず単独で数え、今日のメニューの技能の順位には入れない */
export type Skill = "listening" | "reading" | "writing" | "speaking" | "vocab" | "story";

export interface StudyTotals {
  sessions: number;
  seconds: number;
  correct: number;
  total: number;
}

export interface ReviewSummary {
  feature: "vocab" | "grammar" | "reading" | "listening";
  due: number;
  pending: number;
}

export interface StatsSummary {
  today: StudyTotals;
  skills: { skill: Skill; week: StudyTotals; month: StudyTotals }[];
  /** week(直近7日)と skill は、古いバックエンドの応答には無い(デプロイの順序でずれることがある) */
  types: { type: string; skill?: Skill; week?: StudyTotals; month: StudyTotals }[];
  daily: { date: string; seconds: Record<Skill, number> }[];
  review: Record<string, ReviewSummary>;
}

export interface StudyLogItem {
  id: number;
  feature: string;
  type: string;
  itemId: string | null;
  correct: number | null;
  total: number | null;
  durationSeconds: number;
  createdAt: string;
}

let statsInFlight: Promise<StatsSummary> | null = null;

/** ホームの「今日のメニュー」と「今週の学習」が同時に呼ぶので、取得中は同じ応答を共有して1回で済ませる */
export function fetchStatsSummary() {
  statsInFlight ??= getJson<StatsSummary>("/api/stats/summary", "学習記録の取得に失敗しました").finally(() => {
    statsInFlight = null;
  });
  return statsInFlight;
}

export async function fetchStudyHistory() {
  return getJson<StudyLogItem[]>("/api/stats/history", "履歴の取得に失敗しました");
}

/** 1日分の記録(日本時間の日付 yyyy-MM-dd。新しい順)。ホームの「今週の学習」で、日を選んだときに使う */
export async function fetchStudyDay(date: string) {
  return getJson<StudyLogItem[]>(`/api/stats/day?date=${encodeURIComponent(date)}`, "この日の記録の取得に失敗しました");
}

/** 文法の分野・語彙の品詞・読解/リスニングの設問タイプ別の成績(全期間) */
export interface WeaknessItem {
  feature: "grammar" | "vocab" | "reading" | "listening";
  type: string;
  category: string;
  correct: number;
  total: number;
}

export async function fetchWeakness() {
  return getJson<WeaknessItem[]>("/api/stats/weakness", "弱点分析の取得に失敗しました");
}

// レベル(経験値)と、期限(2027年3月末に Lv.100)までの学習ペース
export interface LevelSummary {
  level: number;
  maxLevel: number;
  totalXp: number;
  /** 今のレベルに上がった累計経験値 */
  levelStartXp: number;
  /** 次のレベルに必要な累計経験値(Lv.100 なら null) */
  nextLevelXp: number | null;
  /** 今日の内訳。total = (answers + time + bonus) × multiplier */
  today: {
    total: number;
    answers: number;
    time: number;
    bonus: number;
    multiplier: number;
    minutes: number;
    skills: number;
  };
  streakDays: number;
  dailyTargetXp: number;
  /** 予定どおりなら今日の始まりに持っているはずの累計経験値 */
  expectedXp: number;
  expectedLevel: number;
  pace: "ahead" | "onTrack" | "behind";
  xpPerDayToGoal: number;
  daysLeft: number;
  goalDate: string;
  recentDays: { date: string; xp: number }[];
}

let backendCommitInFlight: Promise<string | null> | null = null;

/** 動いているサーバーの commit(`/info`。画面の版と比べるのに使う)。取れなければ null。同時の呼び出しは1回に共有する */
export function fetchBackendCommit() {
  backendCommitInFlight ??= getJson<{ commit?: string }>("/info", "版の取得に失敗しました", undefined, undefined, {
    background: true,
  })
    .then((info) => info.commit ?? null)
    .catch(() => null)
    .finally(() => {
      backendCommitInFlight = null;
    });
  return backendCommitInFlight;
}

/** options.background: ヘッダーのレベル表示など、画面が待たない取得。遅くても起動中の通知を出さない */
export async function fetchLevel(options?: SendOptions) {
  return getJson<LevelSummary>("/api/level", "レベルの取得に失敗しました", undefined, undefined, options);
}

export interface DifficultyLevelStat {
  level: number;
  available: number;
  answered: number;
  correct: number;
}

export interface DifficultyStat {
  feature: "grammar" | "vocab" | "reading" | "listening";
  /** 形式(toeic-part2 など)。文法は toeic-part5、語彙は vocab */
  type: string;
  /** レベル1〜5の順に5件 */
  levels: DifficultyLevelStat[];
}

export interface DifficultyReport {
  items: DifficultyStat[];
  /** 問題の入れ替えなどで、レベルが分からず数えられない解答の数 */
  uncounted: number;
}

/** 目標の正答率(%)。難易度の自動調整で1つ上に上げる基準と同じ(サーバーの QuestionPicker と揃える) */
export const DIFFICULTY_TARGET_PERCENT = 85;

export async function fetchDifficultyStats() {
  return getJson<DifficultyReport>("/api/stats/difficulty-levels", "難易度別の成績の取得に失敗しました");
}
