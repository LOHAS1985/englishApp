import type { Idiom } from "../../api/client";

export const ALL = "all";

/** 語句・意味・例文のどれかに検索語(前後の空白を除き、大文字小文字は区別しない)を含むか */
function matchesQuery(idiom: Idiom, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return [idiom.phrase, idiom.meaningJa, idiom.example, idiom.exampleJa].some((s) => s.toLowerCase().includes(q));
}

/** 一覧の絞り込み。level・category は ALL なら絞らない */
export function filterIdioms(list: Idiom[], opts: { query: string; level: string; category: string }): Idiom[] {
  return list.filter(
    (i) =>
      (opts.level === ALL || i.level === opts.level) &&
      (opts.category === ALL || i.category === opts.category) &&
      matchesQuery(i, opts.query),
  );
}

/** 一覧に出てくる値を、出てきた順に重複なしで返す(絞り込みの選択肢) */
export function distinct(list: Idiom[], key: "level" | "category"): string[] {
  return [...new Set(list.map((i) => i[key]))];
}

/** 例文の中の語句を強調するため、**語句** を含む文字列を分ける(例文の語句は活用していることがあるので、**で囲まれた部分だけを強調する) */
export function splitEmphasis(text: string): { text: string; bold: boolean }[] {
  return text
    .split(/\*\*(.+?)\*\*/)
    .map((part, i) => ({ text: part, bold: i % 2 === 1 }))
    .filter((p) => p.text !== "");
}
