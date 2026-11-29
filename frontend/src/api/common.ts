/** 全機能の API で共通に使う補助(履歴の取得・先読みの除外・サーバーの起床・画像や音声の URL)。client.ts から再エクスポートしているので、呼び出し側の import は変えなくてよい */

import { API_BASE, getJson } from "./http";

/** 機能ごとの履歴 API(GET /api/<feature>/history)。取得の形は同じなので、機能名と失敗時の文言だけ渡す */
export const fetchHistory = <T>(feature: string, fallbackError: string) => getJson<T[]>(`/api/${feature}/history`, fallbackError);

/** 画面に表示中の問題を exclude で渡し、次の問題(先読み)で同じ問題が選ばれないようにする */
export const excludeParam = (exclude?: string | null) =>
  exclude ? `exclude=${encodeURIComponent(exclude)}` : "";

/** Render の無料枠はスリープするので、画面を開いた時点で起こしておく(失敗は無視) */
export function wakeUpServer() {
  fetch(`${API_BASE}/health`).catch(() => {});
}

export function toAbsoluteApiUrl(path: string) {
  if (/^https?:\/\//i.test(path)) return path;
  return `${String(API_BASE ?? "").replace(/\/$/, "")}${encodeURI(path)}`;
}
