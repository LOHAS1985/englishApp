/** 同梱の英和辞書を引く。単語帳の同梱語の意味があれば、それを先に出す */
import type { WordbookSense } from "../../api/client";
import { irregularBases, normalizeTerm, regularBases } from "./forms";

export interface WordbookMeaning {
  meaningJa: string;
  senses?: WordbookSense[];
  example?: { en: string; ja: string; answer: string };
}

export interface DictionaryEntry {
  headword: string;
  /** 単語帳の同梱語の意味(無い語は null) */
  wordbook: WordbookMeaning | null;
  /** EJDict の意味(品詞・語義は " / " 区切り)。無ければ null */
  meanings: string[] | null;
}

type Bucket = Record<string, string>;

const buckets = import.meta.glob<Bucket>("../../generated/dictionary/*.json", { import: "default" });

export async function loadBucket(term: string): Promise<Bucket> {
  const load = buckets[`../../generated/dictionary/${term[0]}.json`];
  return load ? load() : {};
}

async function loadWordbook(): Promise<Record<string, WordbookMeaning>> {
  return (await import("virtual:wordbook-meanings")).default;
}

/** 辞書の意味が「〜の過去形・複数形」などの変化形の説明なら true */
const INFLECTION_NOTE = /の(?:過去|複数|現在分詞|比較級|最上級|三人称|3人称)/;

/**
 * 語(または語句)を引く。入力の綴りそのものと、原形の候補のうち載っているものを返す。
 * そのままの綴りで載っている語は、語尾を削った別の語(evening → even)を出さない。
 */
export async function lookupTerm(input: string): Promise<DictionaryEntry[]> {
  const term = normalizeTerm(input);
  if (!term) return [];
  const wordbook = await loadWordbook();
  const entryOf = async (headword: string): Promise<DictionaryEntry | null> => {
    const bucket = await loadBucket(headword);
    const meaning = Object.hasOwn(bucket, headword) ? bucket[headword] : undefined;
    const own = Object.hasOwn(wordbook, headword) ? wordbook[headword] : undefined;
    if (meaning === undefined && !own) return null;
    return { headword, wordbook: own ?? null, meanings: meaning?.split(" / ") ?? null };
  };

  const exact = await entryOf(term);
  // 3単現・複数の s は、別の意味の見出し(works=工場)があっても原形を出す
  const needsBases =
    !exact || term.endsWith("s") || (!exact.wordbook && INFLECTION_NOTE.test(exact.meanings?.join() ?? ""));
  const candidates = [...irregularBases(term), ...(needsBases ? regularBases(term) : [])];
  const bases = await Promise.all([...new Set(candidates)].filter((c) => c !== term).map(entryOf));
  return [exact, ...bases].filter((e) => e !== null);
}

/** 入力で始まる見出し語(短い順ではなく ABC 順) */
export async function suggestTerms(input: string, limit = 8): Promise<string[]> {
  const term = normalizeTerm(input);
  if (term.length < 2) return [];
  const bucket = await loadBucket(term);
  return Object.keys(bucket)
    .filter((key) => key !== term && key.startsWith(term))
    .slice(0, limit);
}
