import type { MockItem } from "../../api/client";

/** 区切りの中の見出し(TOEIC のリーディングの Part 5〜7、英検の大問・リスニングの Part) */
export const PART_TITLES: Record<string, string> = {
  "toeic-part5": "Part 5 短文穴埋め",
  "toeic-part6": "Part 6 長文穴埋め",
  "toeic-part7": "Part 7 読解",
  vocab: "大問1 語彙",
  "eiken-cloze": "大問2 長文の語句空所補充",
  "eiken-long": "大問3 長文の内容一致",
  "eiken-summary": "大問4 ライティング(要約)",
  "eiken-opinion": "大問4 ライティング(意見論述)",
  "eiken-part1": "Part 1 会話の内容一致",
  "eiken-part2": "Part 2 文章の内容一致",
  "eiken-part3": "Part 3 Real-Life 形式の内容一致",
};

/** 試験ごとの画面の文言(模試の説明・目標) */
export const MOCK_LABELS = {
  toeic: { title: "TOEIC 模試", outline: "リスニング 45分・100問 / リーディング 75分・100問" },
  eiken: { title: "英検 模試", outline: "筆記 90分(語彙・長文・ライティング 2題)/ リスニング 30分・29問" },
} as const;

/** 区切りの名前(英検の筆記はライティングを含む) */
export function sectionLabel(skill: string, exam: "toeic" | "eiken"): string {
  if (skill === "listening") return "リスニング";
  return exam === "eiken" ? "筆記" : "リーディング";
}

/** 解答の記録先を区別するキー(リスニングと読解で ID が衝突しないように feature を付ける) */
export function itemKey(item: Pick<MockItem, "feature" | "id">): string {
  return `${item.feature}:${item.id}`;
}

/** 各問題文・音声の最初の設問番号から1つ前までの設問数(設問番号を通し番号にするため) */
export function numberOffsets(items: MockItem[]): number[] {
  let total = 0;
  return items.map((item) => {
    const start = total;
    total += item.questions.length;
    return start;
  });
}

/** 残り秒数を m:ss で表す */
export function formatClock(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

const rateOf = (p: { correct: number; total: number }) => (p.total > 0 ? p.correct / p.total : 1);

/** 正答率が低い形式を先頭にする(同じ率なら、問題数が多い形式を先に。弱点から見直せるように) */
export function byWeakest<T extends { correct: number; total: number }>(parts: T[]): T[] {
  return [...parts].sort((a, b) => rateOf(a) - rateOf(b) || b.total - a.total);
}
