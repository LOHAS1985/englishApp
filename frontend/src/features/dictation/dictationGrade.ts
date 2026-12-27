/**
 * ディクテーションの採点と出題の規則(純粋関数)。
 * 採点はバックエンドの DictationGrader と同じ規則にする(画面で採点して表示し、サーバーは記録のために採点し直す)。
 * 大文字・小文字、句読点、数字の書き方(twelve と 12)は区別せず、順番を保って一致する語の数(最長共通部分列)を数える。
 */
import type { DictationHistoryItem, DictationSet } from "../../api/dictation";

const NUMBERS: Record<string, string> = {
  zero: "0", one: "1", two: "2", three: "3", four: "4", five: "5", six: "6", seven: "7", eight: "8", nine: "9",
  ten: "10", eleven: "11", twelve: "12", thirteen: "13", fourteen: "14", fifteen: "15", sixteen: "16",
  seventeen: "17", eighteen: "18", nineteen: "19", twenty: "20", thirty: "30", forty: "40", fifty: "50",
  sixty: "60", seventy: "70", eighty: "80", ninety: "90", hundred: "100", thousand: "1000",
};

export interface Token {
  /** 表示する語(元の大文字・小文字のまま) */
  display: string;
  /** 比べるための形(小文字。数を表す語は数字) */
  key: string;
}

/** 文を語に分ける。語の途中のアポストロフィ(I'm)と小数点・桁区切り(3.5、1,000)だけ残し、ほかの記号は区切りにする */
export function tokens(text: string): Token[] {
  const s = text.replace(/[‘’]/g, "'").replace(/(\d),(\d)/g, "$1$2");
  const out: Token[] = [];
  for (const raw of s.split(/[^A-Za-z0-9'.]+/)) {
    const w = raw.replace(/^[.']+|[.']+$/g, "");
    if (!w) continue;
    const lower = w.toLowerCase();
    out.push({ display: w, key: NUMBERS[lower] ?? lower });
  }
  return out;
}

export interface Graded {
  /** 英文の語ごとに、書き取れたか。skipped は採点しない語(人名・会社名・地名など。ok は true) */
  expected: { token: Token; ok: boolean; skipped?: boolean }[];
  /** 書き取った語ごとに、英文と合ったか(合わない語は余分・綴りの誤り)。skipped は採点しない語 */
  typed: { token: Token; ok: boolean; skipped?: boolean }[];
  correctWords: number;
  totalWords: number;
}

/** 言いよどみの音(つづりが決まっていない) */
const FILLERS = new Set(["hmm", "hm", "mm", "mmm", "uh", "um", "er", "erm", "ah", "oh", "ooh", "huh", "aha"]);

/**
 * 採点しない語か。バックエンドの DictationNames.isSkipped と同じ規則。
 * names は、セットごとの採点しない語(人名・会社名・地名・大文字の略語・アドレス。小文字。所有の「's」は除いて比べる)。
 * それに加えて、数(数字・数を表す語。key は数字になっている)、1文字(a と I 以外。B-O-B や Room B)、
 * P.M. のような略語、言いよどみの音を採点しない。
 */
function isSkipped(token: Token, names: ReadonlySet<string>): boolean {
  const key = token.key;
  return (
    names.has(key) ||
    names.has(key.replace(/'s$/, "")) ||
    /^[0-9]/.test(key) ||
    (key.length === 1 && key !== "a" && key !== "i") ||
    FILLERS.has(key) ||
    /^[a-z](\.[a-z])+$/.test(key)
  );
}

/**
 * 回答欄に最初から入れておく文字列。英文のうち採点しない語(人名・会社名・地名・数・略語・言いよどみなど)を、
 * 英文の順に空白で並べ、最後に空白を足す(続けて書き取れるように)。採点しない語が無ければ空。
 * 採点は採点しない語を英文からも答えからも除くので、語の位置は点に影響しない。
 */
export function skippedPrefill(expectedText: string, names: readonly string[] = []): string {
  const skip = new Set(names);
  const words = tokens(expectedText)
    .filter((t) => isSkipped(t, skip))
    .map((t) => t.display);
  return words.length > 0 ? `${words.join(" ")} ` : "";
}

/**
 * 英文と書き取った文を比べる。names(採点しない語。人名・会社名・地名)は、英文からも書き取った文からも除いて数える。
 * バックエンドの DictationGrader と同じ規則。
 */
export function grade(expectedText: string, typedText: string, names: readonly string[] = []): Graded {
  const skip = new Set(names);
  const allA = tokens(expectedText);
  const allB = tokens(typedText);
  const a = allA.filter((t) => !isSkipped(t, skip));
  const b = allB.filter((t) => !isSkipped(t, skip));
  const dp: number[][] = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      dp[i][j] = a[i].key === b[j].key ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }
  const okA = new Array<boolean>(a.length).fill(false);
  const okB = new Array<boolean>(b.length).fill(false);
  let i = 0;
  let j = 0;
  while (i < a.length && j < b.length) {
    if (a[i].key === b[j].key) {
      okA[i++] = true;
      okB[j++] = true;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      i++;
    } else {
      j++;
    }
  }
  // 採点しない語は、元の位置に戻して返す(画面では灰色で出す)
  let ia = 0;
  let ib = 0;
  return {
    expected: allA.map((token) => (isSkipped(token, skip) ? { token, ok: true, skipped: true } : { token, ok: okA[ia++] })),
    typed: allB.map((token) => (isSkipped(token, skip) ? { token, ok: true, skipped: true } : { token, ok: okB[ib++] })),
    correctWords: dp[0][0],
    totalWords: a.length,
  };
}

export const isAllCorrect = (g: Pick<Graded, "correctWords" | "totalWords">) =>
  g.totalWords > 0 && g.correctWords === g.totalWords;

/** 出題する形式のまとまり。TOEIC を先に置く(TOEIC までは TOEIC を優先するため) */
export const DICTATION_GROUPS = [
  { key: "toeic", label: "TOEIC Part 3・4", types: ["toeic-part3", "toeic-part4"] },
  { key: "eiken", label: "英検 リスニング", types: ["eiken-part1", "eiken-part2", "eiken-part3"] },
] as const;

export type DictationGroupKey = (typeof DICTATION_GROUPS)[number]["key"];

/** まだ出していないセットから1つ選ぶ。無ければ null */
export function pickSet(
  sets: DictationSet[],
  group: DictationGroupKey,
  seen: ReadonlySet<string>,
  random: () => number = Math.random,
): DictationSet | null {
  const types: readonly string[] = DICTATION_GROUPS.find((g) => g.key === group)?.types ?? [];
  const candidates = sets.filter((s) => types.includes(s.type) && !seen.has(s.setId));
  if (candidates.length === 0) return null;
  return candidates[Math.floor(random() * candidates.length)];
}

/** 最近の解答から、聞き取れなかった語を多い順に数える(冠詞などの短い機能語も、聞き落としやすいので含める) */
export function missedWords(
  history: DictationHistoryItem[],
  limit = 20,
  /** セットごとの採点しない語(セットID → 語)。人名・地名が「聞き取れなかった語」に並ばないようにする */
  namesOf: ReadonlyMap<string, readonly string[]> = new Map(),
): { word: string; count: number }[] {
  const counts = new Map<string, { word: string; count: number }>();
  for (const h of history) {
    for (const e of grade(h.expected, h.typed, namesOf.get(h.setId)).expected) {
      if (e.ok || e.skipped) continue;
      const c = counts.get(e.token.key) ?? { word: e.token.display.toLowerCase(), count: 0 };
      c.count++;
      counts.set(e.token.key, c);
    }
  }
  return [...counts.values()].sort((x, y) => y.count - x.count || x.word.localeCompare(y.word)).slice(0, limit);
}
