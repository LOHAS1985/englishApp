/**
 * ホームの表示と試験日の設定。端末ごとにブラウザへ保存する(端末が変われば、マイページで設定し直す)。
 * 試験日は「あと何日」の表示に使う。英検の日付は2027年第1回の一次試験(本会場。二次は7/4・7/11)。変わったときのため、マイページで直せるようにしている。
 */
export interface HomeSettings {
  /** ホームに「今日の30分メニュー」を出すか。既定は出さない */
  showTodayMenu: boolean;
  /** TOEIC(オンライン受験)の受験日 yyyy-MM-dd */
  toeicDate: string;
  /** 英検準1級 2027年第1回(一次試験)の日 yyyy-MM-dd */
  eikenDate: string;
}

export const DEFAULT_HOME_SETTINGS: HomeSettings = {
  showTodayMenu: false,
  toeicDate: "2027-01-31",
  eikenDate: "2027-05-30",
};

const KEY = "homeSettings";
const DATE = /^\d{4}-\d{2}-\d{2}$/;

const validDate = (v: unknown, fallback: string) => (typeof v === "string" && DATE.test(v) && !Number.isNaN(Date.parse(v)) ? v : fallback);

/** 保存された値が壊れていても、既定の設定に戻して動かす */
export function parseHomeSettings(raw: string | null): HomeSettings {
  if (!raw) return DEFAULT_HOME_SETTINGS;
  try {
    const v: unknown = JSON.parse(raw);
    if (typeof v !== "object" || v === null) return DEFAULT_HOME_SETTINGS;
    const o = v as Record<string, unknown>;
    return {
      showTodayMenu: o.showTodayMenu === true,
      toeicDate: validDate(o.toeicDate, DEFAULT_HOME_SETTINGS.toeicDate),
      eikenDate: validDate(o.eikenDate, DEFAULT_HOME_SETTINGS.eikenDate),
    };
  } catch {
    return DEFAULT_HOME_SETTINGS;
  }
}

export function loadHomeSettings(): HomeSettings {
  try {
    return parseHomeSettings(localStorage.getItem(KEY));
  } catch {
    return DEFAULT_HOME_SETTINGS;
  }
}

export function saveHomeSettings(settings: HomeSettings) {
  try {
    localStorage.setItem(KEY, JSON.stringify(settings));
  } catch {
    // 保存できなくても、この画面の間は設定が効く
  }
}

/** 日本時間の今日(yyyy-MM-dd) */
export function todayJstDate(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Tokyo" }).format(now);
}

/** 今日から target までの日数(当日は 0、過ぎていれば負) */
export function daysUntil(target: string, today: string = todayJstDate()): number {
  return Math.round((Date.parse(`${target}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000);
}
