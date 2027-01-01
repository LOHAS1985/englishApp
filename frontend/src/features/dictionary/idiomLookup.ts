/** 辞書で引くイディオム(同梱の一覧) */
import type { Idiom } from "../../api/client";
import { irregularBases, normalizeTerm, regularBases } from "./forms";

/** 入力の語句(took over のような変化形は原形でも)に当たるイディオム */
export function findIdioms(list: Idiom[], input: string): Idiom[] {
  const term = normalizeTerm(input);
  if (!term.includes(" ")) return [];
  const terms = new Set([term, ...irregularBases(term), ...regularBases(term)]);
  return list.filter((i) => terms.has(normalizeTerm(i.phrase)));
}

/** 入力で始まるイディオム(ABC 順) */
export function suggestIdioms(list: Idiom[], input: string, limit = 8): string[] {
  const term = normalizeTerm(input);
  if (term.length < 2) return [];
  return list
    .map((i) => i.phrase)
    .filter((p) => normalizeTerm(p) !== term && normalizeTerm(p).startsWith(term))
    .sort((a, b) => a.localeCompare(b))
    .slice(0, limit);
}
