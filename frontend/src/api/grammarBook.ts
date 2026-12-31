/** 文法の教科書で保存した項目の API。client.ts から再エクスポートする */
import { getJson, jsonBody, send } from "./http";

/** 保存した項目の指し先。項目には ID が無いので、章・節の ID と見出しで指す */
export interface SavedItemRef {
  chapterId: string;
  sectionId: string;
  heading: string;
}

// 画面は保存を待たずに表示を変えるので、どちらも裏の通信にする(遅くても起動中の通知を出さない)
export function fetchSavedItems() {
  return getJson<SavedItemRef[]>("/api/grammar-book/saved", "保存した項目の取得に失敗しました", undefined, undefined, {
    background: true,
  });
}

export async function putSavedItem(item: SavedItemRef, saved: boolean) {
  await send("/api/grammar-book/saved", "保存に失敗しました", jsonBody("PUT", { ...item, saved }), undefined, {
    background: true,
  });
}
