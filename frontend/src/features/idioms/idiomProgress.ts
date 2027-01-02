import type { Idiom, IdiomColor, IdiomProgress } from "../../api/client";

export type ProgressMap = ReadonlyMap<string, IdiomProgress>;

/** 復習の間隔(日)。サーバー(IdiomProgress)・単語帳と同じ */
const INTERVAL_DAYS = [1, 3, 7, 14, 30];

/** 出題の選ばれやすさ(単語帳の WordbookColor と同じ値): 復習日が来た語・色付きの未出題の語・どちらでもない語 */
const WEIGHTS: Record<IdiomColor, { due: number; fresh: number; other: number }> = {
  NONE: { due: 2, fresh: 10, other: 25 },
  BLUE: { due: 1, fresh: 1, other: 1 },
  YELLOW: { due: 2, fresh: 10, other: 2 },
  RED: { due: 4, fresh: 10, other: 5 },
};

/** 無色の語と復習日が来た色付きの語の両方があるとき、無色の語を出す確率(単語帳と同じ) */
export const UNCOLORED_RATE = 0.9;

/** 前回間違えたものを出し直す確率と、まだ一度も出していないものがある間の確率(単語帳の WordbookPicker と同じ) */
export const REVIEW_RATE = 0.15;
export const REVIEW_RATE_WHILE_UNSEEN = 0.03;

export const EMPTY_PROGRESS: IdiomProgress = {
  idiomId: "",
  color: "NONE",
  timesAsked: 0,
  timesCorrect: 0,
  reviewStage: null,
  nextDueDate: null,
  lastAskedAt: null,
};

/** 日本時間の今日(yyyy-MM-dd)。復習日の判定に使う(サーバーも日本時間) */
export function todayJst(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Tokyo" }).format(now);
}

function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export const colorOf = (progress: ProgressMap, id: string): IdiomColor => progress.get(id)?.color ?? "NONE";

const isDue = (p: IdiomProgress | undefined, today: string) => !!p?.nextDueDate && p.nextDueDate <= today;
const isUnseen = (p: IdiomProgress | undefined) => !p || p.reviewStage === null;
/** 前回間違えたもの。間違えると段階が 0 になり、翌日以降に正解するまで 0 のまま */
const isLastWrong = (p: IdiomProgress | undefined) => p?.reviewStage === 0;

/**
 * 解答を画面の状態に反映する(サーバーの IdiomProgress.recordAnswer と同じ規則)。
 * 間違えたら赤にして翌日に復習、正解したら復習日が来ていれば間隔を延ばす。色は正解しても自動では変えない
 */
export function applyAnswer(progress: ProgressMap, id: string, correct: boolean, today: string, now = new Date()): Map<string, IdiomProgress> {
  const next = new Map(progress);
  const p = { ...EMPTY_PROGRESS, ...next.get(id), idiomId: id };
  p.timesAsked += 1;
  p.lastAskedAt = now.toISOString();
  if (!correct) {
    p.reviewStage = 0;
    p.nextDueDate = addDays(today, INTERVAL_DAYS[0]);
    p.color = "RED";
  } else {
    p.timesCorrect += 1;
    if (p.reviewStage === null) {
      p.reviewStage = 1;
      p.nextDueDate = addDays(today, INTERVAL_DAYS[1]);
    } else if (!p.nextDueDate || p.nextDueDate <= today) {
      p.reviewStage = Math.min(p.reviewStage + 1, INTERVAL_DAYS.length - 1);
      p.nextDueDate = addDays(today, INTERVAL_DAYS[p.reviewStage]);
    }
  }
  next.set(id, p);
  return next;
}

export function applyColor(progress: ProgressMap, id: string, color: IdiomColor): Map<string, IdiomProgress> {
  const next = new Map(progress);
  next.set(id, { ...EMPTY_PROGRESS, ...next.get(id), idiomId: id, color });
  return next;
}

export function applyImportant(progress: ProgressMap, id: string, important: boolean): Map<string, IdiomProgress> {
  const next = new Map(progress);
  next.set(id, { ...EMPTY_PROGRESS, ...next.get(id), idiomId: id, important });
  return next;
}

export const isImportant = (progress: ProgressMap, id: string): boolean => progress.get(id)?.important === true;

function weighted<T>(items: T[], weight: (t: T) => number, random: () => number): T {
  const total = items.reduce((s, t) => s + weight(t), 0);
  let roll = random() * total;
  for (const item of items) {
    roll -= weight(item);
    if (roll < 0) return item;
  }
  return items[items.length - 1];
}

/**
 * 次に出すイディオム。選び方は単語帳(サーバーの WordbookPicker)と同じ:
 * 最初に、前回間違えたものを約15%(まだ一度も出していないものがある間は約3%)の確率で出し直す。
 * 当たらなければ、前回間違えたものを除いた残り(残りが無ければ前回間違えたもの)から次のように選ぶ。
 * 無色のものと、復習日が来た色付きのものの両方があれば 9:1 で無色を先に(無色の中では未出題を一様に、無ければ最後に出したのが古い順)。
 * 片方だけならその方。無ければ色付きの未出題(青は後回し)、それも無ければ色の重みで選ぶ。
 * ホームに戻るまでに出したもの(seen)は出さない。出せるものが無ければ null
 */
export function pickIdiom(
  list: Idiom[],
  progress: ProgressMap,
  seen: ReadonlySet<string>,
  today: string,
  random: () => number = Math.random,
): Idiom | null {
  let pool = list.filter((i) => !seen.has(i.id));
  if (pool.length === 0) return null;
  const wrong = pool.filter((i) => isLastWrong(progress.get(i.id)));
  if (wrong.length > 0) {
    const others = pool.filter((i) => !isLastWrong(progress.get(i.id)));
    const rate = others.some((i) => isUnseen(progress.get(i.id))) ? REVIEW_RATE_WHILE_UNSEEN : REVIEW_RATE;
    if (others.length === 0 || random() < rate) return wrong[Math.floor(random() * wrong.length)];
    pool = others;
  }
  const color = (i: Idiom) => colorOf(progress, i.id);
  const uncolored = pool.filter((i) => color(i) === "NONE");
  const dueColored = pool.filter((i) => color(i) !== "NONE" && isDue(progress.get(i.id), today));
  const unseen = pool.filter((i) => isUnseen(progress.get(i.id)));

  if (uncolored.length > 0 && (dueColored.length === 0 || random() < UNCOLORED_RATE)) {
    const never = uncolored.filter((i) => isUnseen(progress.get(i.id)));
    if (never.length > 0) return never[Math.floor(random() * never.length)];
    return uncolored.reduce((a, b) =>
      (progress.get(a.id)?.lastAskedAt ?? "") <= (progress.get(b.id)?.lastAskedAt ?? "") ? a : b,
    );
  }
  if (dueColored.length > 0) return weighted(dueColored, (i) => WEIGHTS[color(i)].due, random);
  if (unseen.length > 0) return weighted(unseen, (i) => WEIGHTS[color(i)].fresh, random);
  return weighted(pool, (i) => WEIGHTS[color(i)].other, random);
}

/** メニューの集計。語数と色ごとの個数、今日の復習(復習日が来たもの)、まだ出していないもの */
export interface IdiomSummary {
  total: number;
  none: number;
  blue: number;
  yellow: number;
  red: number;
  due: number;
  unseen: number;
  /** 重要語句に指定した数 */
  important: number;
}

export function summarize(list: Idiom[], progress: ProgressMap, today: string): IdiomSummary {
  const s: IdiomSummary = { total: list.length, none: 0, blue: 0, yellow: 0, red: 0, due: 0, unseen: 0, important: 0 };
  for (const idiom of list) {
    const p = progress.get(idiom.id);
    const color = p?.color ?? "NONE";
    if (color === "BLUE") s.blue += 1;
    else if (color === "YELLOW") s.yellow += 1;
    else if (color === "RED") s.red += 1;
    else s.none += 1;
    if (isDue(p, today)) s.due += 1;
    if (isUnseen(p)) s.unseen += 1;
    if (p?.important) s.important += 1;
  }
  return s;
}
