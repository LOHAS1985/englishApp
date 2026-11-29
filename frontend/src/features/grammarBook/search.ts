import type { Chapter } from "../../content/grammarBook/types";

/**
 * 文法の教科書の検索。章ごとの本文(見出し・解説・例文・注意・表・まとめ など)から、語を含む場所を探す。
 * - 空白で区切った語は、すべて含むものだけに当たる(AND)。大文字・小文字は区別しない。全角・半角も揃える。
 * - 1つの項目の中のどこかに全部の語があれば、その項目を1件として返す(項目ごとに1件)。
 */

/** 検索結果の一覧の最大件数 */
export const SEARCH_LIMIT = 80;

/** 検索結果の1件。どの章・節・項目にあるかで、開くページを決める */
export interface BookHit {
  chapterId: string;
  chapterNo: number;
  chapterTitle: string;
  /** 節の ID。章の説明やまとめのように節に属さないときは null */
  sectionId: string | null;
  sectionTitle: string | null;
  /** 節の中の項目の番号(0 始まり)。項目に属さないときは null */
  itemIndex: number | null;
  /** どこで当たったか(「項目」「例文」「注意」など) */
  where: string;
  /** 当たった前後の文(** は外してある) */
  snippet: string;
}

/** 検索の語を、比べやすい形にする(全角・半角、大文字・小文字をそろえる) */
export function normalizeText(text: string): string {
  return text.normalize("NFKC").toLowerCase();
}

/** 検索の入力を語に分ける(空白で区切り、空の語は捨てる) */
export function queryTerms(query: string): string[] {
  return normalizeText(query)
    .split(/\s+/)
    .filter((t) => t.length > 0);
}

const SNIPPET_BEFORE = 24;
const SNIPPET_AFTER = 40;

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** 当たった語の前後を切り出す(** は外す)。語が見つからなければ先頭を返す */
function snippetAround(text: string, terms: string[]): string {
  const plain = text.replace(/\*\*/g, "");
  // 正規化すると文字数が変わることがあるので、切り出しは元の文字列で探す
  const match = new RegExp(escapeRegExp(terms[0]), "i").exec(plain);
  if (!match) return plain.slice(0, SNIPPET_BEFORE + SNIPPET_AFTER);
  const start = Math.max(0, match.index - SNIPPET_BEFORE);
  const end = Math.min(plain.length, match.index + match[0].length + SNIPPET_AFTER);
  return `${start > 0 ? "…" : ""}${plain.slice(start, end)}${end < plain.length ? "…" : ""}`;
}

/** 文章の中で語に当たる部分を、当たった・当たらないの区切りに分ける(表示の強調用) */
export function highlightParts(text: string, terms: string[]): { text: string; hit: boolean }[] {
  if (terms.length === 0) return [{ text, hit: false }];
  // 長い語から先に当てる(「仮定法過去」と「仮定法」の両方があるときに長い方を使う)
  const pattern = [...terms]
    .sort((a, b) => b.length - a.length)
    .map(escapeRegExp)
    .join("|");
  const parts: { text: string; hit: boolean }[] = [];
  let last = 0;
  for (const m of text.matchAll(new RegExp(pattern, "gi"))) {
    const at = m.index ?? 0;
    if (at > last) parts.push({ text: text.slice(last, at), hit: false });
    parts.push({ text: m[0], hit: true });
    last = at + m[0].length;
  }
  if (last < text.length) parts.push({ text: text.slice(last), hit: false });
  return parts;
}

/** 検索の対象になる、一まとまりの文章。項目は、見出し・解説・例文などをまとめて1つにする */
interface Part {
  where: string;
  text: string;
}

interface Unit {
  sectionIndex: number | null;
  itemIndex: number | null;
  parts: Part[];
}

function unitsOf(chapter: Chapter): Unit[] {
  const units: Unit[] = [];
  const alone = (where: string, text: string, sectionIndex: number | null = null) =>
    units.push({ sectionIndex, itemIndex: null, parts: [{ where, text }] });

  alone("章の説明", chapter.lead);
  chapter.summary.forEach((line) => alone("まとめ", line));
  chapter.sections.forEach((section, sectionIndex) => {
    alone("節", section.title, sectionIndex);
    alone("節の導入", section.intro, sectionIndex);
    if (section.examNote) alone("試験", section.examNote, sectionIndex);
    section.items.forEach((item, itemIndex) => {
      const parts: Part[] = [
        { where: "項目", text: item.heading },
        { where: "解説", text: item.explanation },
        ...item.examples.map((ex) => ({ where: "例文", text: [ex.en, ex.ja, ex.note ?? ""].join(" ").trim() })),
        ...(item.cautions ?? []).map((c) => ({ where: "注意", text: c })),
      ];
      if (item.table) {
        const cells = [item.table.caption ?? "", ...item.table.headers, ...item.table.rows.flat()];
        parts.push({ where: "表", text: cells.join(" ").trim() });
      }
      units.push({ sectionIndex, itemIndex, parts });
    });
  });
  return units;
}

/** 1つの章の中で、語をすべて含む場所を探す(項目は1件)。章の名前に当たれば、先頭に「章」として出す */
export function searchChapter(chapter: Chapter, query: string): BookHit[] {
  const terms = queryTerms(query);
  if (terms.length === 0) return [];

  const base = { chapterId: chapter.id, chapterNo: chapter.no, chapterTitle: chapter.title };
  const hits: BookHit[] = [];

  const titleText = normalizeText(chapter.title);
  if (terms.every((t) => titleText.includes(t))) {
    hits.push({ ...base, sectionId: null, sectionTitle: null, itemIndex: null, where: "章", snippet: chapter.title });
  }

  for (const unit of unitsOf(chapter)) {
    const joined = unit.parts.map((p) => normalizeText(p.text)).join("\n");
    if (!terms.every((t) => joined.includes(t))) continue;

    // 表示する場所は、先頭の語に最初に当たった部分(無ければ先頭の部分)
    const part = unit.parts.find((p) => normalizeText(p.text).includes(terms[0])) ?? unit.parts[0];
    const section = unit.sectionIndex === null ? null : chapter.sections[unit.sectionIndex];
    hits.push({
      ...base,
      sectionId: section ? section.id : null,
      sectionTitle: section ? section.title : null,
      itemIndex: unit.itemIndex,
      where: part.where,
      snippet: snippetAround(part.text, terms),
    });
  }
  return hits;
}

/** 書けている全章から探す。章の順(目次の順)に並べ、SEARCH_LIMIT 件まで */
export function searchBook(chapters: Chapter[], query: string, limit = SEARCH_LIMIT): BookHit[] {
  const sorted = [...chapters].sort((a, b) => a.no - b.no);
  const hits: BookHit[] = [];
  for (const chapter of sorted) {
    hits.push(...searchChapter(chapter, query));
    if (hits.length >= limit) break;
  }
  return hits.slice(0, limit);
}
