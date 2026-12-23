/**
 * ホームの学習メニューの区分(試験対策・語彙・文法など)の開閉。端末ごとにブラウザへ保存する。
 * 閉じている区分の見出しだけを覚える(何も保存していなければ、すべて開く)。
 */
const KEY = "homeSectionsClosed";

/** 保存された値が壊れていても、すべて開いた状態に戻して動かす */
export function parseClosedSections(raw: string | null): string[] {
  if (!raw) return [];
  try {
    const v: unknown = JSON.parse(raw);
    return Array.isArray(v) ? v.filter((t): t is string => typeof t === "string") : [];
  } catch {
    return [];
  }
}

function loadClosed(): string[] {
  try {
    return parseClosedSections(localStorage.getItem(KEY));
  } catch {
    return [];
  }
}

export function isSectionClosed(title: string): boolean {
  return loadClosed().includes(title);
}

export function saveSectionClosed(title: string, closed: boolean) {
  const others = loadClosed().filter((t) => t !== title);
  try {
    localStorage.setItem(KEY, JSON.stringify(closed ? [...others, title] : others));
  } catch {
    // 保存できなくても、この画面の間は開閉が効く
  }
}
