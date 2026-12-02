import type { Idiom } from "../../api/client";

export const ALL = "all";

/** 語句・意味・例文のどれかに検索語(前後の空白を除き、大文字小文字は区別しない)を含むか */
function matchesQuery(idiom: Idiom, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return [idiom.phrase, idiom.meaningJa, plainExample(idiom.example), idiom.exampleJa].some((s) => s.toLowerCase().includes(q));
}

/** 水準の絞り込みの選択肢(単語帳と同じ 1〜4) */
export const DIFFICULTIES = [1, 2, 3, 4];

/** 一覧の絞り込み。level・category・difficulty は ALL(省略も同じ)なら絞らない */
export function filterIdioms(
  list: Idiom[],
  opts: { query: string; level: string; category: string; difficulty?: number | typeof ALL },
): Idiom[] {
  const difficulty = opts.difficulty ?? ALL;
  return list.filter(
    (i) =>
      (opts.level === ALL || i.level === opts.level) &&
      (opts.category === ALL || i.category === opts.category) &&
      (difficulty === ALL || i.difficulty === difficulty) &&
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

/** 例文の **…** を外した文(一覧の検索・読み上げに使う) */
export function plainExample(example: string): string {
  return example.replace(/\*\*/g, "");
}

/** 穴埋めの答え(例文の **…** の部分。活用形が入っている)。印が無ければ原形 */
export function blankOf(idiom: Idiom): string {
  return /\*\*(.+?)\*\*/.exec(idiom.example)?.[1] ?? idiom.phrase;
}

/** 例文を、空欄の前・後に分ける(空欄の位置に入力欄を置くため)。印が無ければ全文を前に入れる */
export function splitAtBlank(example: string): { before: string; after: string } {
  const m = /\*\*(.+?)\*\*/.exec(example);
  if (!m) return { before: example, after: "" };
  return { before: example.slice(0, m.index), after: example.slice(m.index + m[0].length) };
}

/** 答えの比べ方。大文字小文字・余分な空白・アポストロフィの種類は区別しない(サーバーの Idiom.normalize と同じ) */
export function normalizeAnswer(s: string): string {
  return s.replace(/’/g, "'").trim().replace(/\s+/g, " ").toLowerCase();
}

export function isFillCorrect(idiom: Idiom, typed: string): boolean {
  return normalizeAnswer(typed) !== "" && normalizeAnswer(typed) === normalizeAnswer(blankOf(idiom));
}

/** 穴埋めのヒント。語ごとに頭文字と文字数(例: came up with → c___ u_ w___)。活用の形も分かる */
export function fillHint(idiom: Idiom): string {
  return blankOf(idiom)
    .split(" ")
    .map((w) => w.charAt(0) + "_".repeat(Math.max(w.length - 1, 0)))
    .join(" ");
}

/**
 * 穴埋めで次に出すイディオム。ホームに戻るまでに出したもの(seen)は出さない。
 * 前回間違えたもの(missed)が残っていれば半分の確率で先に出す。出せるものが無ければ null
 */
export function pickFillIdiom(
  list: Idiom[],
  seen: ReadonlySet<string>,
  missed: ReadonlySet<string>,
  random: () => number = Math.random,
): Idiom | null {
  const fresh = list.filter((i) => !seen.has(i.id));
  if (fresh.length === 0) return null;
  const retry = fresh.filter((i) => missed.has(i.id));
  const pool = retry.length > 0 && random() < 0.5 ? retry : fresh;
  return pool[Math.floor(random() * pool.length)];
}

/**
 * 4択(日本語訳を選ぶ)の選択肢。正解の訳 + 同じ種類(なければ全体)の別のイディオムの訳を3つ、並びを混ぜて返す。
 * 訳が同じ別のイディオムは誤答に入れない(正解が2つになるため)
 */
export function buildChoiceOptions(list: Idiom[], answer: Idiom, random: () => number = Math.random): Idiom[] {
  const usable = (i: Idiom) => i.id !== answer.id && i.meaningJa !== answer.meaningJa;
  const shuffle = <T,>(a: T[]) => [...a].sort(() => random() - 0.5);
  const same = shuffle(list.filter((i) => usable(i) && i.category === answer.category));
  const rest = shuffle(list.filter((i) => usable(i) && i.category !== answer.category));
  const wrong: Idiom[] = [];
  for (const i of [...same, ...rest]) {
    if (wrong.length === 3) break;
    if (!wrong.some((w) => w.meaningJa === i.meaningJa)) wrong.push(i);
  }
  return shuffle([answer, ...wrong]);
}
