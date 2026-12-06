/**
 * 試験日から逆算した学習計画(ホームの「試験までの計画」)。画面側の純粋関数で組み立てる。
 * 試験日は端末に保存し、画面で変えられる(未保存なら公式サイトで確かめた日程を使う)。
 */

/** 日付は日本時間の YYYY-MM-DD */
export interface ExamDates {
  toeic: string;
  eikenFirst: string;
  eikenSecond: string;
}

/**
 * 既定の試験日(利用者の受験予定。2026-12-06 に更新)。
 * TOEIC は オンライン受験 2027-01-31、英検は 2027年 第1回 一次(本会場)2027-05-30、
 * 二次は本会場A日程 2027-07-04(英検協会の日程ページより)
 */
export const DEFAULT_EXAM_DATES: ExamDates = {
  toeic: "2027-01-31",
  eikenFirst: "2027-05-30",
  eikenSecond: "2027-07-04",
};

/** 公式の日程(試験日ごとの申込締切・結果の公開日)。画面で変えた試験日がこの表にあれば、その締切も出す */
interface OfficialSession {
  date: string;
  applyBy?: string;
  applyNote?: string;
  resultOn?: string;
  resultLabel?: string;
}

const TOEIC_SESSIONS: OfficialSession[] = [
  { date: "2027-01-24", applyBy: "2026-12-09", applyNote: "15:00 締切", resultOn: "2027-02-11", resultLabel: "TOEIC のデジタル公式認定証" },
  { date: "2027-02-14", applyBy: "2027-01-07", applyNote: "15:00 締切", resultOn: "2027-03-04", resultLabel: "TOEIC のデジタル公式認定証" },
];

const EIKEN_FIRST_SESSIONS: OfficialSession[] = [
  {
    date: "2027-01-24",
    applyBy: "2026-12-14",
    applyNote: "クレジットカード払い。コンビニ・Pay-easy 払いは 12/11",
    resultOn: "2027-02-15",
    resultLabel: "英検 一次の合否公開",
  },
  { date: "2027-05-30", resultOn: "2027-06-21", resultLabel: "英検 一次の合否公開" },
];

const EIKEN_SECOND_SESSIONS: OfficialSession[] = [
  { date: "2027-02-28", resultOn: "2027-03-09", resultLabel: "英検 二次の合否公開" },
  { date: "2027-03-07", resultOn: "2027-03-16", resultLabel: "英検 二次の合否公開" },
  { date: "2027-07-04", resultOn: "2027-07-13", resultLabel: "英検 二次の合否公開" },
];

/** 模試は試験の4週間前から解き始め、2週間前までに1回目、試験の前日までに2回目を終える */
const MOCK_START_DAYS = 28;
const MOCK_SECOND_DAYS = 14;
/** 試験前の最後の週は、新しい問題より間違えた問題の見直しを中心にする */
const FINAL_WEEK_DAYS = 7;

export type PhaseId = "build" | "mock" | "final" | "second" | "done";

export interface Phase {
  id: PhaseId;
  title: string;
  advice: string;
}

export type EventKind = "exam" | "deadline" | "mock" | "result";

export interface PlanEvent {
  id: string;
  kind: EventKind;
  date: string;
  label: string;
  note?: string;
  /** 模試の予定のときの画面 */
  path?: string;
  /** 模試を済ませた(模試の履歴から判断) */
  done?: boolean;
}

export interface ExamPlan {
  today: string;
  phase: Phase;
  /** 今日以降の予定(日付順)。済んだ模試の予定は、期限が過ぎるまで残す */
  events: PlanEvent[];
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** 日本時間の今日(YYYY-MM-DD) */
export function jstToday(now: number = Date.now()): string {
  return new Date(now + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

const toDay = (date: string) => Math.round(Date.parse(`${date}T00:00:00Z`) / DAY_MS);
const fromDay = (day: number) => new Date(day * DAY_MS).toISOString().slice(0, 10);

/** a から b までの日数(b が後なら正) */
export function daysBetween(a: string, b: string): number {
  return toDay(b) - toDay(a);
}

export const addDays = (date: string, days: number) => fromDay(toDay(date) + days);

/** 模試を解いた日(日本時間)の一覧。試験ごと */
export interface MockDates {
  toeic: string[];
  eiken: string[];
}

function mockEvents(exam: "toeic" | "eiken", examDate: string, taken: string[]): PlanEvent[] {
  const start = addDays(examDate, -MOCK_START_DAYS);
  // 4週間前から試験の前日までに解いた回数で、1回目・2回目を済みにする
  const count = taken.filter((d) => d >= start && d < examDate).length;
  const name = exam === "toeic" ? "TOEIC" : "英検";
  const path = exam === "toeic" ? "/mock" : "/mock/eiken";
  return [
    { id: `${exam}-mock-1`, kind: "mock", date: addDays(examDate, -MOCK_SECOND_DAYS - 1), label: `${name} の模試 1回目`, note: `${addDays(examDate, -MOCK_START_DAYS).slice(5).replace("-", "/")} から解ける`, path, done: count >= 1 },
    { id: `${exam}-mock-2`, kind: "mock", date: addDays(examDate, -2), label: `${name} の模試 2回目`, note: "1回目で間違えた形式を練習してから", path, done: count >= 2 },
  ];
}

function officialEvents(prefix: string, sessions: OfficialSession[], date: string): PlanEvent[] {
  const s = sessions.find((x) => x.date === date);
  if (!s) return [];
  const events: PlanEvent[] = [];
  if (s.applyBy) events.push({ id: `${prefix}-apply`, kind: "deadline", date: s.applyBy, label: `${prefix === "toeic" ? "TOEIC" : "英検"} の申込締切`, note: s.applyNote });
  if (s.resultOn && s.resultLabel) events.push({ id: `${prefix}-result`, kind: "result", date: s.resultOn, label: s.resultLabel });
  return events;
}

/** 今の時期。一番近い筆記の試験(TOEIC・英検一次)までの日数で決め、筆記が終わったら英検二次の対策にする */
export function phaseOf(today: string, dates: ExamDates): Phase {
  const written = [dates.toeic, dates.eikenFirst].filter((d) => d >= today).sort();
  const next = written[0];
  if (next) {
    const left = daysBetween(today, next);
    if (left <= FINAL_WEEK_DAYS) {
      return { id: "final", title: "総仕上げ", advice: "新しい問題より、間違えた問題の見直しと復習を中心に。前日は早めに休む" };
    }
    if (left <= MOCK_START_DAYS) {
      return { id: "mock", title: "模試と仕上げ", advice: "模試を本番の時間で解き、点の低かった形式を今日のメニューで練習する" };
    }
    return { id: "build", title: "弱点の強化", advice: "今日の30分メニューを毎日。正答率の低い形式が優先して出る" };
  }
  if (dates.eikenSecond >= today) {
    return { id: "second", title: "英検 二次の対策", advice: "面接練習を毎日1セット。模範解答を声に出して、時間内に話す練習をする" };
  }
  return { id: "done", title: "試験はすべて終わりました", advice: "試験日を変えると、次の計画を作ります" };
}

/** 計画を作る。mocks は模試の履歴(まだ取れていなければ空でよい。済みの印が付かないだけ) */
export function buildExamPlan(today: string, dates: ExamDates, mocks: MockDates = { toeic: [], eiken: [] }): ExamPlan {
  const all: PlanEvent[] = [
    { id: "toeic-exam", kind: "exam", date: dates.toeic, label: "TOEIC L&R" },
    { id: "eiken-first", kind: "exam", date: dates.eikenFirst, label: "英検準1級 一次" },
    { id: "eiken-second", kind: "exam", date: dates.eikenSecond, label: "英検準1級 二次" },
    ...officialEvents("toeic", TOEIC_SESSIONS, dates.toeic),
    ...officialEvents("eiken", EIKEN_FIRST_SESSIONS, dates.eikenFirst),
    ...officialEvents("eiken2", EIKEN_SECOND_SESSIONS, dates.eikenSecond),
    ...mockEvents("toeic", dates.toeic, mocks.toeic),
    ...mockEvents("eiken", dates.eikenFirst, mocks.eiken),
  ];
  const order: Record<EventKind, number> = { deadline: 0, mock: 1, exam: 2, result: 3 };
  const events = all
    .filter((e) => e.date >= today)
    .sort((a, b) => a.date.localeCompare(b.date) || order[a.kind] - order[b.kind] || a.id.localeCompare(b.id));
  return { today, phase: phaseOf(today, dates), events };
}

const DATES_KEY = "englishApp.examDates";

const isDate = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);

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

export function saveExamDates(dates: ExamDates | null) {
  try {
    if (dates) localStorage.setItem(DATES_KEY, JSON.stringify(dates));
    else localStorage.removeItem(DATES_KEY);
  } catch {
    // 保存できなくても、今回の表示には使う
  }
}

/** 模試の履歴の作成日時(日本時間の文字列 "2026-12-05T21:00:00" など)から日付だけを取る */
export const mockDay = (createdAt: string) => createdAt.slice(0, 10);
