import type { Idiom } from "../../api/client";
import { ALL_SEEN_MESSAGE, markSeen, seenIn } from "../../shared/sessionSeen";
import { isImportant, pickIdiom, type ProgressMap } from "./idiomProgress";

export const NO_IMPORTANT_MESSAGE = "重要語句に指定したイディオムがありません。一覧か解答後の画面で指定してください";
export const IMPORTANT_LOAD_MESSAGE = "重要語句を読み込めませんでした。通信できる状態でもう一度お試しください";

/**
 * 次に出すイディオム(4択・穴埋めで共通)。重要語句だけのときは指定したものから選び、出した範囲は通常の出題と分ける
 * (単語帳と同じ。通常の出題で出したものも練習でき、重要語句の練習で出したものは通常の出題では出し直さない)。
 * 出せないときは理由を返す
 */
export function nextIdiom(
  list: Idiom[],
  progress: ProgressMap,
  scope: string,
  importantOnly: boolean,
  today: string,
): { idiom: Idiom } | { message: string } {
  const pool = importantOnly ? list.filter((i) => isImportant(progress, i.id)) : list;
  if (pool.length === 0 && importantOnly) return { message: NO_IMPORTANT_MESSAGE };
  const importantScope = `${scope}-important`;
  const idiom = pickIdiom(pool, progress, seenIn(importantOnly ? importantScope : scope), today);
  if (!idiom) return { message: ALL_SEEN_MESSAGE };
  markSeen(scope, idiom.id);
  if (importantOnly) markSeen(importantScope, idiom.id);
  return { idiom };
}
