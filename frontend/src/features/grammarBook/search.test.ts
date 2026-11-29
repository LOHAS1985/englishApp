import { describe, expect, it } from "vitest";
import type { Chapter, Item } from "../../content/grammarBook/types";
import { highlightParts, queryTerms, searchBook, searchChapter } from "./search";

const item = (heading: string, explanation: string, extra: Partial<Item> = {}): Item => ({
  heading,
  explanation,
  examples: [],
  ...extra,
});

const CHAPTER: Chapter = {
  id: "comparison",
  no: 15,
  title: "比較",
  lead: "比べる表現のまとめです。",
  sections: [
    {
      id: "degree",
      title: "比較級と最上級",
      intro: "形容詞の比べ方。",
      keywords: [],
      items: [
        item("as ... as", "同じくらいを表す。", {
          examples: [{ en: "He is **as tall as** me.", ja: "彼は私と同じくらい背が高い。" }],
        }),
        item("比較級", "Ｈｏｔ の比べ方。", { cautions: ["than を忘れない"] }),
      ],
    },
    {
      id: "subjunctive",
      title: "仮定法",
      intro: "事実と違うことを言う。",
      keywords: [],
      items: [
        item("仮定法過去", "If I were ... の形。", {
          table: { headers: ["形", "例"], rows: [["were", "If I were rich"]] },
        }),
      ],
      examNote: "if 節の動詞に注意",
    },
  ],
  summary: ["as as は同じ程度"],
  quiz: [],
};

describe("queryTerms", () => {
  it("空白で分け、全角・半角と大文字・小文字をそろえる", () => {
    expect(queryTerms("  比較   Ｈｏｔ ")).toEqual(["比較", "hot"]);
    expect(queryTerms("   ")).toEqual([]);
  });
});

describe("searchChapter", () => {
  it("語を含む場所を、どこで当たったかと一緒に出す", () => {
    const hits = searchChapter(CHAPTER, "同じ");
    expect(hits.map((h) => h.where)).toEqual(["まとめ", "解説"]);
    expect(hits[1]).toMatchObject({ sectionId: "degree", sectionTitle: "比較級と最上級", itemIndex: 0 });
  });

  it("語はすべて含む必要がある(AND)。同じ項目の中の別々の場所に散っていてもよい", () => {
    const hits = searchChapter(CHAPTER, "as 同じ");
    // まとめ(1文に両方ある)と、項目 as ... as(見出しと解説に分かれている)
    expect(hits.map((h) => h.where)).toEqual(["まとめ", "項目"]);
    expect(hits[1]).toMatchObject({ sectionId: "degree", itemIndex: 0 });
  });

  it("全角・半角、大文字・小文字を区別しない", () => {
    const hits = searchChapter(CHAPTER, "ＨＯＴ");
    expect(hits).toHaveLength(1);
    expect(hits[0]).toMatchObject({ where: "解説", sectionId: "degree", itemIndex: 1 });
  });

  it("章の名前・節・項目の見出しに当たれば、それぞれ出す", () => {
    const hits = searchChapter(CHAPTER, "比較");
    expect(hits.map((h) => h.where)).toEqual(["章", "節", "項目"]);
    expect(hits[0]).toMatchObject({ sectionId: null, itemIndex: null });
  });

  it("注意・試験・表の中も検索する", () => {
    expect(searchChapter(CHAPTER, "than")[0]).toMatchObject({ where: "注意", itemIndex: 1 });
    expect(searchChapter(CHAPTER, "注意")).toEqual([
      expect.objectContaining({ where: "試験", sectionId: "subjunctive", itemIndex: null }),
    ]);
    expect(searchChapter(CHAPTER, "rich")[0]).toMatchObject({ where: "表", sectionId: "subjunctive", itemIndex: 0 });
  });

  it("見つからない語・空の入力は、結果が空", () => {
    expect(searchChapter(CHAPTER, "存在しない語")).toEqual([]);
    expect(searchChapter(CHAPTER, "   ")).toEqual([]);
  });

  it("** は外して、当たった前後の文を出す", () => {
    const [hit] = searchChapter(CHAPTER, "tall");
    expect(hit).toMatchObject({ where: "例文", itemIndex: 0 });
    expect(hit?.snippet).toBe("He is as tall as me. 彼は私と同じくらい背が高い。");
  });

  it("長い文は、語の前後だけを切り出し、切った所に … を付ける", () => {
    const long: Chapter = { ...CHAPTER, lead: "あ".repeat(50) + "target" + "い".repeat(50), sections: [], summary: [] };
    const [hit] = searchChapter(long, "target");
    expect(hit?.snippet).toBe("…" + "あ".repeat(24) + "target" + "い".repeat(40) + "…");
  });
});

describe("searchBook", () => {
  const OTHER: Chapter = { ...CHAPTER, id: "other", no: 20, title: "別の章" };

  it("章の順(目次の順)に並べる", () => {
    const hits = searchBook([OTHER, CHAPTER], "同じ");
    expect(hits.map((h) => h.chapterId)).toEqual(["comparison", "comparison", "other", "other"]);
  });

  it("件数の上限を超えたら、そこで打ち切る", () => {
    expect(searchBook([CHAPTER, OTHER], "同じ", 1)).toHaveLength(1);
  });
});

describe("highlightParts", () => {
  it("当たった語を、当たらなかった部分と分けて返す(大文字・小文字は区別しない)", () => {
    expect(highlightParts("Hello world HELLO", ["hello"])).toEqual([
      { text: "Hello", hit: true },
      { text: " world ", hit: false },
      { text: "HELLO", hit: true },
    ]);
  });

  it("長い語を先に当てる", () => {
    expect(highlightParts("仮定法過去の形", ["仮定法", "仮定法過去"])).toEqual([
      { text: "仮定法過去", hit: true },
      { text: "の形", hit: false },
    ]);
  });

  it("記号を含む語も、そのまま当てる", () => {
    expect(highlightParts("a.b axb", ["a.b"])).toEqual([
      { text: "a.b", hit: true },
      { text: " axb", hit: false },
    ]);
  });

  it("語が無ければ、全体を当たらなかった部分として返す", () => {
    expect(highlightParts("本文", [])).toEqual([{ text: "本文", hit: false }]);
  });
});
