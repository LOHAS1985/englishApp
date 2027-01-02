/**
 * EJDict の意味の文字列(語義は " / " 区切り。《他》《C》などの記号、【発音】、『重要語』)を読む純粋関数。
 * 画面と vite.config.ts(単語帳の語の発音記号を取り出す)の両方で使うので、ほかのファイルを読み込まない
 */

/** 発音記号(アメリカ英語)。【】の中の日本語を含まないもの。イギリス英語の表記(| 英…)は落とす。無ければ null */
export function pronunciationOf(meaning: string): string | null {
  for (const match of meaning.matchAll(/【([^】]*)】/g)) {
    const first = match[1].split("|")[0].trim();
    if (/[a-zəæɑɔʌɪʊɛɜθðʃʒŋ]/.test(first) && !/[ぁ-んァ-ヶ一-鿿]/.test(first)) return first;
  }
  return null;
}

const POS_MARKS: Record<string, string> = {
  他: "動詞",
  自: "動詞",
  名: "名詞",
  C: "名詞",
  U: "名詞",
  形: "形容詞",
  副: "副詞",
  前: "前置詞",
  接: "接続詞",
  代: "代名詞",
  間: "間投詞",
  助: "助動詞",
};

/** 品詞ごとに出す語義の数(全部は「辞書の意味をすべて見る」で出す) */
const SENSES_PER_POS = 2;

export interface PosMeaning {
  /** 品詞。記号から分からなければ null */
  pos: string | null;
  meaningJa: string;
}

/** 記号・発音・『』を外した語義 */
function plainSense(sense: string): string {
  return sense
    .replace(/【[^】]*】/g, "")
    .replace(/《[^》]*》/g, "")
    .replace(/[『』]/g, "")
    .trim();
}

/**
 * EJDict の語義を品詞ごとにまとめる(出てきた順)。記号の無い語義は、直前の品詞に含める。
 * 単語帳に無い語でも、動詞・名詞の意味を見分けられるようにするため
 */
export function groupByPos(meanings: string[]): PosMeaning[] {
  const groups = new Map<string | null, string[]>();
  let pos: string | null = null;
  for (const sense of meanings) {
    const mark = [...sense.matchAll(/《([^》]*)》/g)].map((m) => m[1]).find((m) => Object.hasOwn(POS_MARKS, m));
    if (mark) pos = POS_MARKS[mark];
    const text = plainSense(sense);
    if (!text) continue;
    const list = groups.get(pos) ?? [];
    if (list.length < SENSES_PER_POS) list.push(text);
    groups.set(pos, list);
  }
  return [...groups].map(([p, list]) => ({ pos: p, meaningJa: list.join("、") }));
}
