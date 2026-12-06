/**
 * ホームの表示の設定。端末ごとにブラウザへ保存する(端末が変われば、マイページで設定し直す)。
 * 試験日は「試験までの計画」(shared/examPlan.ts)が持つ。
 */
export interface HomeSettings {
  /** ホームに「今日の30分メニュー」を出すか。既定は出さない */
  showTodayMenu: boolean;
}

export const DEFAULT_HOME_SETTINGS: HomeSettings = { showTodayMenu: false };

const KEY = "homeSettings";

/** 保存された値が壊れていても、既定の設定に戻して動かす */
export function parseHomeSettings(raw: string | null): HomeSettings {
  if (!raw) return DEFAULT_HOME_SETTINGS;
  try {
    const v: unknown = JSON.parse(raw);
    if (typeof v !== "object" || v === null) return DEFAULT_HOME_SETTINGS;
    return { showTodayMenu: (v as Record<string, unknown>).showTodayMenu === true };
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
