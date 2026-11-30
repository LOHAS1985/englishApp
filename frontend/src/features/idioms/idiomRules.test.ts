import { describe, expect, it } from "vitest";
import type { Idiom } from "../../api/client";
import { ALL, distinct, filterIdioms, splitEmphasis } from "./idiomRules";

const idiom = (id: string, phrase: string, extra: Partial<Idiom> = {}): Idiom => ({
  id,
  phrase,
  meaningJa: "意味",
  example: `We ${phrase} today.`,
  exampleJa: "今日それをする。",
  category: "句動詞",
  level: "TOEIC",
  ...extra,
});

const list = [
  idiom("i001", "follow up on", { meaningJa: "〜のフォローをする", level: "TOEIC", category: "ビジネス" }),
  idiom("i002", "put up with", { meaningJa: "〜を我慢する", level: "英検準1級", category: "句動詞" }),
  idiom("i003", "under the weather", { meaningJa: "体調がすぐれない", level: "物語・会話", category: "口語・比喩" }),
];

describe("filterIdioms", () => {
  it("条件なしなら全部、試験・種類で絞れる", () => {
    expect(filterIdioms(list, { query: "", level: ALL, category: ALL })).toHaveLength(3);
    expect(filterIdioms(list, { query: "", level: "英検準1級", category: ALL }).map((i) => i.id)).toEqual(["i002"]);
    expect(filterIdioms(list, { query: "", level: ALL, category: "口語・比喩" }).map((i) => i.id)).toEqual(["i003"]);
  });

  it("語句・意味・例文で探せる(大文字小文字・前後の空白は無視)", () => {
    expect(filterIdioms(list, { query: "  PUT UP ", level: ALL, category: ALL }).map((i) => i.id)).toEqual(["i002"]);
    expect(filterIdioms(list, { query: "我慢", level: ALL, category: ALL }).map((i) => i.id)).toEqual(["i002"]);
    expect(filterIdioms(list, { query: "weather today", level: ALL, category: ALL }).map((i) => i.id)).toEqual(["i003"]);
    expect(filterIdioms(list, { query: "zzz", level: ALL, category: ALL })).toEqual([]);
  });
});

describe("distinct / splitEmphasis", () => {
  it("絞り込みの選択肢は、出てきた順に重複なし", () => {
    expect(distinct([...list, idiom("i004", "carry out")], "level")).toEqual(["TOEIC", "英検準1級", "物語・会話"]);
  });

  it("**で囲んだ部分だけを強調として分ける", () => {
    expect(splitEmphasis("We **put up with** it.")).toEqual([
      { text: "We ", bold: false },
      { text: "put up with", bold: true },
      { text: " it.", bold: false },
    ]);
    expect(splitEmphasis("plain")).toEqual([{ text: "plain", bold: false }]);
  });
});
