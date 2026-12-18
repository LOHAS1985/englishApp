import type { PracticeFeature } from "../../api/outbox";

/** 間違えた理由。何が足りなかったかを自分で書き留め、対策に回す時間の見当をつけるためのもの */
export type MistakeReason = "word" | "grammar" | "usage" | "listen" | "misread" | "time" | "careless" | "guess";

export interface ReasonInfo {
  label: string;
  /** 対策に使える機能(無ければ null) */
  remedy: { label: string; path: string } | null;
}

export const REASONS: Record<MistakeReason, ReasonInfo> = {
  word: { label: "語句を知らなかった", remedy: { label: "単語帳", path: "/wordbook" } },
  grammar: { label: "文法を知らなかった", remedy: { label: "文法の教科書", path: "/grammar-book" } },
  usage: { label: "語の使い方・語法を知らなかった", remedy: { label: "イディオム", path: "/idioms" } },
  listen: { label: "聞き取れなかった", remedy: { label: "ディクテーション", path: "/dictation" } },
  misread: { label: "本文・設問を読み違えた", remedy: null },
  time: { label: "時間が足りなかった", remedy: null },
  careless: { label: "うっかり選び間違えた", remedy: null },
  guess: { label: "勘で選んだ", remedy: null },
};

/** 技能ごとに選べる理由(ここに無い理由は、その技能の問題では出さない) */
export const REASONS_BY_FEATURE: Record<PracticeFeature, MistakeReason[]> = {
  grammar: ["grammar", "word", "careless", "guess"],
  vocab: ["word", "usage", "careless", "guess"],
  reading: ["word", "grammar", "misread", "time", "guess"],
  listening: ["listen", "word", "misread", "guess"],
};

/** 理由を書き留めた設問を、端末のブラウザに保存する。キーは「技能:問題ID#設問番号」 */
export type ReasonMap = Record<string, MistakeReason>;

const STORAGE_KEY = "englishApp.mistakeReasons";

export const reasonKey = (feature: PracticeFeature, itemId: string, questionNo: number) => `${feature}:${itemId}#${questionNo}`;

const isReason = (v: unknown): v is MistakeReason => typeof v === "string" && v in REASONS;

/** 保存された値が壊れていても、空から始める */
export function parseReasons(raw: string | null): ReasonMap {
  if (!raw) return {};
  try {
    const value: unknown = JSON.parse(raw);
    if (typeof value !== "object" || value === null || Array.isArray(value)) return {};
    const out: ReasonMap = {};
    for (const [key, reason] of Object.entries(value as Record<string, unknown>)) {
      if (isReason(reason)) out[key] = reason;
    }
    return out;
  } catch {
    return {};
  }
}

export function loadReasons(): ReasonMap {
  try {
    return parseReasons(localStorage.getItem(STORAGE_KEY));
  } catch {
    return {};
  }
}

/** 理由を付ける。いま付いている理由と同じものを選んだら外す(押し直して取り消せる) */
export function withReason(map: ReasonMap, key: string, reason: MistakeReason): ReasonMap {
  const next = { ...map };
  if (next[key] === reason) delete next[key];
  else next[key] = reason;
  return next;
}

export function saveReasons(map: ReasonMap) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(map));
  } catch {
    // 保存できなくても、この画面の間は反映される
  }
}

export interface ReasonSummary {
  /** 理由ごとの設問数(多い順。同数は REASONS の並び順) */
  counts: { reason: MistakeReason; count: number }[];
  /** 理由をまだ書いていない設問数 */
  untagged: number;
}

/** 一覧に出ている設問(間違えたもの)の理由を数える */
export function summarizeReasons(feature: PracticeFeature, mistakes: { itemId: string; questionNos: number[] }[], map: ReasonMap): ReasonSummary {
  const tally = new Map<MistakeReason, number>();
  let untagged = 0;
  for (const m of mistakes) {
    for (const no of m.questionNos) {
      const reason = map[reasonKey(feature, m.itemId, no)];
      if (reason) tally.set(reason, (tally.get(reason) ?? 0) + 1);
      else untagged++;
    }
  }
  const order = Object.keys(REASONS);
  const counts = [...tally.entries()]
    .map(([reason, count]) => ({ reason, count }))
    .sort((a, b) => b.count - a.count || order.indexOf(a.reason) - order.indexOf(b.reason));
  return { counts, untagged };
}

/** 理由で絞り込む(null なら全部)。設問が1つも残らない問題は出さない */
export function filterByReason<T extends { itemId: string; questionNos: number[] }>(
  feature: PracticeFeature,
  mistakes: T[],
  map: ReasonMap,
  reason: MistakeReason | null,
): T[] {
  if (!reason) return mistakes;
  const out: T[] = [];
  for (const m of mistakes) {
    const questionNos = m.questionNos.filter((no) => map[reasonKey(feature, m.itemId, no)] === reason);
    if (questionNos.length > 0) out.push({ ...m, questionNos });
  }
  return out;
}
