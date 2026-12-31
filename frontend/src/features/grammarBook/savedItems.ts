import { useEffect, useSyncExternalStore } from "react";
import { fetchSavedItems, putSavedItem, type SavedItemRef } from "../../api/grammarBook";
import { HttpError } from "../../api/http";

/**
 * 保存した項目。正はサーバー(スマホと PC で同じ一覧にするため)。
 * ボタンはすぐ反映し、ブラウザに控えてから裏で送る。送れなかった分(pending)は、次に教科書を開いたときに送り直す。
 */

export interface PendingChange extends SavedItemRef {
  saved: boolean;
}

export interface SavedState {
  items: SavedItemRef[];
  pending: PendingChange[];
}

const STORAGE_KEY = "grammarBook.saved";
/** サーバーから取り直す間隔。ページを移るたびに読まないようにする(DB の転送量を増やさない) */
export const SYNC_INTERVAL_MS = 5 * 60 * 1000;

export const itemKey = (r: SavedItemRef) => JSON.stringify([r.chapterId, r.sectionId, r.heading]);

const isRef = (v: unknown): v is SavedItemRef => {
  if (typeof v !== "object" || v === null) return false;
  const r = v as Record<string, unknown>;
  return typeof r.chapterId === "string" && typeof r.sectionId === "string" && typeof r.heading === "string";
};

const toRef = ({ chapterId, sectionId, heading }: SavedItemRef): SavedItemRef => ({ chapterId, sectionId, heading });

/** 保存された値が壊れていても、空から始める */
export function parseSaved(raw: string | null): SavedState {
  try {
    const value = JSON.parse(raw ?? "null") as { items?: unknown; pending?: unknown } | null;
    const items = Array.isArray(value?.items) ? value.items.filter(isRef) : [];
    const pending = Array.isArray(value?.pending)
      ? value.pending.filter((p): p is PendingChange => isRef(p) && typeof (p as PendingChange).saved === "boolean")
      : [];
    return { items, pending };
  } catch {
    return { items: [], pending: [] };
  }
}

/** 一覧に、保存する・外すの変更を重ねる(保存順を保つ) */
export function applyChanges(items: SavedItemRef[], changes: PendingChange[]): SavedItemRef[] {
  let out = items;
  for (const c of changes) {
    const key = itemKey(c);
    const has = out.some((i) => itemKey(i) === key);
    if (c.saved && !has) out = [...out, toRef(c)];
    if (!c.saved && has) out = out.filter((i) => itemKey(i) !== key);
  }
  return out;
}

function load(): SavedState {
  try {
    return parseSaved(localStorage.getItem(STORAGE_KEY));
  } catch {
    return { items: [], pending: [] };
  }
}

let state: SavedState | null = null;
let syncedAt = 0;
// 送る・取るを1本の列にする(押した順に送り、取得が送信を追い越さないようにする)
let queue: Promise<void> = Promise.resolve();
// 同じ画面の複数のボタンが同時に合わせに来ても、1回にまとめる
let syncing: Promise<void> | null = null;
const listeners = new Set<() => void>();

const snapshot = () => (state ??= load());

function update(next: SavedState) {
  state = next;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // 保存できなくても、この画面の間は反映される
  }
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  // 別のタブで保存した内容を、古い内容で上書きしないように読み直す
  const onStorage = (e: StorageEvent) => {
    if (e.key !== STORAGE_KEY) return;
    state = null;
    listener();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

/** 送れていない変更を順に送る。通信できなければそこで止め、次の機会に送る */
async function flush() {
  for (const change of snapshot().pending) {
    try {
      await putSavedItem(toRef(change), change.saved);
    } catch (e) {
      // 内容が受け付けられない(400)ものは、送り直しても通らないので捨てる
      if (!(e instanceof HttpError && e.status === 400)) return;
    }
    // 送っている間に押し直されていたら、新しい方は残す
    update({ ...snapshot(), pending: snapshot().pending.filter((p) => p !== change) });
  }
}

function enqueue(task: () => Promise<void>) {
  queue = queue.then(task).catch(() => {});
  return queue;
}

/** 送れていない分を送ってから、サーバーの一覧に合わせる */
export function syncSavedItems(now = Date.now()) {
  syncing ??= enqueue(async () => {
    await flush();
    if (now - syncedAt < SYNC_INTERVAL_MS) return;
    const server = await fetchSavedItems();
    if (!Array.isArray(server)) return;
    syncedAt = now;
    const { pending } = snapshot();
    update({ items: applyChanges(server.filter(isRef).map(toRef), pending), pending });
  }).finally(() => {
    syncing = null;
  });
  return syncing;
}

export function setSaved(item: SavedItemRef, saved: boolean) {
  const current = snapshot();
  const change = { ...toRef(item), saved };
  update({
    items: applyChanges(current.items, [change]),
    pending: [...current.pending.filter((p) => itemKey(p) !== itemKey(item)), change],
  });
  return enqueue(flush);
}

/** 保存した項目の一覧。開いたときにサーバーと合わせる */
export function useSavedItems() {
  const { items } = useSyncExternalStore(subscribe, snapshot);
  useEffect(() => {
    void syncSavedItems();
  }, []);
  const keys = new Set(items.map(itemKey));
  return { items, isSaved: (item: SavedItemRef) => keys.has(itemKey(item)) };
}

/** テスト用。覚えている内容を捨てて、ブラウザの保存から読み直す */
export function resetSavedItemsForTest() {
  state = null;
  syncedAt = 0;
  queue = Promise.resolve();
  syncing = null;
}
