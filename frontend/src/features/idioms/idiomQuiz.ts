import type { Idiom, IdiomQuizKind } from "../../api/client";
import type { AnswerRow } from "../../api/picker";

/** 乱数(テストで差し替える。0以上1未満) */
export type Rand = () => number;

/** 入力した語句を比べやすい形にする(サーバーの IdiomBank.normalize と同じ規則) */
export function normalizePhrase(text: string): string {
  return text.toLowerCase().replace(/’/g, "'").trim().replace(/[.,!?;:]+$/, "").trim().replace(/\s+/g, " ");
}

export function isFillCorrect(idiom: Idiom, typed: string): boolean {
  return typed.trim() !== "" && normalizePhrase(typed) === normalizePhrase(idiom.phrase);
}

/** 穴埋めのヒント。語ごとに頭文字と文字数を出す(follow up on → "f_____ u_ o_") */
export function hintOf(phrase: string): string {
  return phrase
    .split(/\s+/)
    .map((w) => w[0] + "_".repeat(Math.max(0, w.length - 1)))
    .join(" ");
}

function shuffled<T>(items: T[], rand: Rand): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export interface ChoiceOption {
  /** 選んだときに送る値(その意味を持つイディオムの ID) */
  idiomId: string;
  text: string;
}

/**
 * 日本語訳を選ぶ4択。誤答の意味は、同じ種類(句動詞など)のイディオムから選ぶ(足りなければ全体から)。
 * 同じ意味の文字列は重ねない(正解が2つに見えないように)
 */
export function buildChoiceOptions(idiom: Idiom, all: Idiom[], rand: Rand): ChoiceOption[] {
  const taken = new Set([idiom.meaningJa]);
  const others = all.filter((i) => i.id !== idiom.id);
  const pool = [...shuffled(others.filter((i) => i.category === idiom.category), rand), ...shuffled(others, rand)];
  const options: ChoiceOption[] = [{ idiomId: idiom.id, text: idiom.meaningJa }];
  for (const i of pool) {
    if (options.length === 4) break;
    if (taken.has(i.meaningJa)) continue;
    taken.add(i.meaningJa);
    options.push({ idiomId: i.id, text: i.meaningJa });
  }
  return shuffled(options, rand);
}

/**
 * 次に出すイディオム。ホームに戻るまでに出したものは出さない。
 * 直近で間違えたもの(重み4)→まだ解いていないもの(3)→直近で正解したもの(1)の順に出やすくする
 * @param rowsNewestFirst 解答履歴(新しい順。itemId は "<イディオム ID>:<形式>")
 */
export function pickIdiom(
  all: Idiom[],
  kind: IdiomQuizKind,
  rowsNewestFirst: AnswerRow[],
  seen: ReadonlySet<string>,
  rand: Rand,
): Idiom | null {
  const last = new Map<string, boolean | null>();
  for (const r of rowsNewestFirst) if (!last.has(r.itemId)) last.set(r.itemId, r.correct);
  const candidates = all.filter((i) => !seen.has(i.id));
  if (candidates.length === 0) return null;
  const weight = (i: Idiom) => {
    const state = last.get(`${i.id}:${kind}`);
    return state === undefined ? 3 : state === false ? 4 : 1;
  };
  let r = rand() * candidates.reduce((sum, i) => sum + weight(i), 0);
  for (const i of candidates) {
    r -= weight(i);
    if (r < 0) return i;
  }
  return candidates[candidates.length - 1];
}
