import type { Idiom, IdiomColor, IdiomProgress } from "../../api/client";
import { irregularBases, regularBases } from "../dictionary/forms";

export const ALL = "all";

/** 利用者が追加した語句か(ID の頭が u。同梱の一覧は i) */
export const isOwnIdiom = (idiom: Idiom) => idiom.id.startsWith("u");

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

/** 穴埋めに出せるか(例文に空欄の印がある。追加した語句は例文が無いことがある) */
export const hasBlank = (idiom: Idiom) => /\*\*(.+?)\*\*/.test(idiom.example);

/**
 * 入力した例文の中から語句(came up with のような活用した形も)を探して、**…** で囲む。
 * すでに囲んであればそのまま、例文が空なら空文字。見つからなければ null
 */
export function markPhrase(example: string, phrase: string): string | null {
  const text = example.trim();
  if (!text || /\*\*(.+?)\*\*/.test(text)) return text;
  const target = normalizeAnswer(phrase);
  const length = target.split(" ").length;
  const words = [...text.matchAll(/[A-Za-z'’-]+/g)];
  for (let i = 0; i + length <= words.length; i++) {
    const last = words[i + length - 1]!;
    const start = words[i]!.index;
    const end = last.index + last[0].length;
    const span = text.slice(start, end);
    const term = normalizeAnswer(span);
    if (term === target || irregularBases(term).includes(target) || regularBases(term).includes(target)) {
      return `${text.slice(0, start)}**${span}**${text.slice(end)}`;
    }
  }
  return null;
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

/** 訳に使われている漢字2文字の並び(「中止」「延期」など)。近い意味の訳を見分けるために使う */
function kanjiBigrams(text: string): Set<string> {
  const out = new Set<string>();
  for (const run of text.match(/[一-鿿]+/g) ?? []) {
    for (let i = 0; i + 1 < run.length; i++) out.add(run.slice(i, i + 2));
  }
  return out;
}

/** 訳を「、」で区切った言い方の一覧。かっこ書きと「〜」「～」、先頭の「を」「に」を除く(「〜に関して、〜について」→「関して」「ついて」) */
function meaningParts(text: string): string[] {
  return text
    .replace(/[(（][^)）]*[)）]/g, "")
    .split("、")
    .map((p) => p.replace(/[〜～]/g, "").trim().replace(/^[をに]/, ""))
    .filter((p) => p !== "");
}

/**
 * 片方の言い方がもう片方に含まれる(「キャスター」と「男性キャスター」のような上位の語と下位の語。1文字なら漢字だけ)か、
 * 同じカタカナ4文字以上を含む(「ニュースキャスター」と「男性キャスター」)。サーバーの WordbookPicker と揃える
 */
function includesPart(a: string, b: string): boolean {
  const [shorter, longer] = a.length <= b.length ? [a, b] : [b, a];
  if (shorter === longer || ((shorter.length >= 2 || /^[一-鿿々]$/.test(shorter)) && longer.includes(shorter))) return true;
  return (shorter.match(/[ァ-ヶー]{4,}/g) ?? []).some((run) =>
    Array.from({ length: run.length - 3 }, (_, i) => run.slice(i, i + 4)).some((part) => longer.includes(part)),
  );
}

/**
 * 2つの訳が近い意味か。同じ漢字の語(2文字以上)を含むか、「、」で区切った言い方のどれかが同じ・片方がもう片方を含むなら
 * 近いとみなす(例: as if と as though は「まるで～のように」、so that と in order that は「～するために」。
 * かなだけの訳は漢字で見分けられないため)
 */
export function similarMeaning(a: string, b: string): boolean {
  const x = kanjiBigrams(a);
  for (const g of kanjiBigrams(b)) if (x.has(g)) return true;
  const parts = meaningParts(a);
  return meaningParts(b).some((p) => parts.some((q) => includesPart(p, q)));
}

/**
 * 4択(日本語訳を選ぶ)の選択肢。正解の訳 + 別のイディオムの訳を3つ、並びを混ぜて返す。
 * 誤答は、正解ともほかの誤答とも、訳が同じ・意味が近いもの(例: 「〜を中止する」と「〜を中止にする」)を避け
 * (正解が2つになる・上位の語と下位の語が並ぶため)、そのうえで同じ種類のものを先に選ぶ。
 * 避けていると3つ集まらないときだけ、意味の近いものも使う
 */
export function buildChoiceOptions(list: Idiom[], answer: Idiom, random: () => number = Math.random): Idiom[] {
  const usable = (i: Idiom) => i.id !== answer.id && i.meaningJa !== answer.meaningJa;
  const shuffle = <T,>(a: T[]) => [...a].sort(() => random() - 0.5);
  const candidates = list.filter(usable);
  // 追加した語句は種類が無い(「自分で追加」どうしを誤答に並べると、毎回同じ顔ぶれになる)ので、全体から選ぶ
  const ordered = isOwnIdiom(answer)
    ? shuffle(candidates)
    : [
        ...shuffle(candidates.filter((i) => i.category === answer.category)),
        ...shuffle(candidates.filter((i) => i.category !== answer.category)),
      ];
  const wrong: Idiom[] = [];
  for (const i of ordered) {
    if (wrong.length === 3) break;
    if (![answer, ...wrong].some((c) => similarMeaning(c.meaningJa, i.meaningJa))) wrong.push(i);
  }
  for (const i of ordered) {
    if (wrong.length === 3) break;
    if (!wrong.some((w) => w.meaningJa === i.meaningJa)) wrong.push(i);
  }
  return shuffle([answer, ...wrong]);
}

/** 一覧の絞り込み。色のほか、今日の復習(復習日が来たもの)と未学習(まだ一度も出していないもの)。単語帳と同じ */
export type IdiomFilter = IdiomColor | "ALL" | "DUE" | "UNSEEN";

export function matchesIdiomFilter(p: IdiomProgress | undefined, filter: IdiomFilter, today: string): boolean {
  switch (filter) {
    case "ALL":
      return true;
    case "DUE":
      return !!p?.nextDueDate && p.nextDueDate <= today;
    case "UNSEEN":
      return !p || p.reviewStage === null;
    default:
      return (p?.color ?? "NONE") === filter;
  }
}

/** 並べ替え(単語帳と同じ名前)。登録順は同梱の並びのまま */
export type IdiomSort = "ADDED" | "ALPHABET" | "COLOR" | "ACCURACY" | "DUE";

const COLOR_RANK: Record<IdiomColor, number> = { RED: 0, YELLOW: 1, NONE: 2, BLUE: 3 };

/** 並べ替えた新しい配列を返す。同じ順位は登録順(元の並び)のまま */
export function sortIdioms(list: Idiom[], progress: ReadonlyMap<string, IdiomProgress>, sort: IdiomSort): Idiom[] {
  const accuracy = (p: IdiomProgress | undefined) => (!p || p.timesAsked === 0 ? null : p.timesCorrect / p.timesAsked);
  const compare = (a: Idiom, b: Idiom): number => {
    const pa = progress.get(a.id);
    const pb = progress.get(b.id);
    switch (sort) {
      case "ALPHABET":
        return a.phrase.localeCompare(b.phrase);
      case "COLOR":
        return COLOR_RANK[pa?.color ?? "NONE"] - COLOR_RANK[pb?.color ?? "NONE"];
      case "ACCURACY": {
        // 出したものを正答率の低い順に、まだ出していないものは最後に
        const x = accuracy(pa);
        const y = accuracy(pb);
        if (x === null || y === null) return x === y ? 0 : x === null ? 1 : -1;
        return x - y || (pb?.timesAsked ?? 0) - (pa?.timesAsked ?? 0);
      }
      case "DUE": {
        // 復習日が近い順。復習日のないもの(まだ出していないもの)は最後に
        const x = pa?.nextDueDate ?? null;
        const y = pb?.nextDueDate ?? null;
        if (x === y) return 0;
        if (x === null) return 1;
        if (y === null) return -1;
        return x < y ? -1 : 1;
      }
      default:
        return 0;
    }
  };
  return list
    .map((idiom, index) => ({ idiom, index }))
    .sort((a, b) => compare(a.idiom, b.idiom) || a.index - b.index)
    .map((x) => x.idiom);
}
