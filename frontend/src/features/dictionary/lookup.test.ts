import { describe, expect, it } from "vitest";
import { irregularBases, normalizeTerm, regularBases } from "./forms";
import { lookupTerm, suggestTerms } from "./lookup";

const headwords = async (term: string) => (await lookupTerm(term)).map((e) => e.headword);

describe("原形の候補", () => {
  it("記号と大文字を整える", () => {
    expect(normalizeTerm(" “Don’t” ")).toBe("don't");
    expect(normalizeTerm("123")).toBe("");
  });

  it("語尾の変化と不規則変化を戻す", () => {
    expect(regularBases("stopped")).toContain("stop");
    expect(regularBases("studies")).toContain("study");
    expect(regularBases("making")).toContain("make");
    expect(regularBases("thing")).not.toContain("the");
    expect(irregularBases("took over")).toEqual(["take over"]);
  });
});

describe("辞書を引く", () => {
  it("本文の変化形から原形が引ける", async () => {
    expect(await headwords("Studies,")).toContain("study");
    expect(await headwords("went")).toEqual(["went", "go"]);
    expect(await headwords("announced")).toContain("announce");
  });

  it("そのままの綴りで載っている語は、語尾を削った別の語を出さない", async () => {
    expect(await headwords("evening")).toEqual(["evening"]);
  });

  it("単語帳の同梱語は、その意味も付く", async () => {
    const [entry] = await lookupTerm("abandon");
    expect(entry?.wordbook?.meaningJa).toBeTruthy();
    expect(entry?.meanings?.length).toBeGreaterThan(0);
  });

  it("無い語と空の入力は空。Object の組み込みの名前も引っかからない", async () => {
    expect(await headwords("zzzqqq")).toEqual([]);
    expect(await headwords("  ")).toEqual([]);
    expect(await headwords("constructor")).not.toContain("__proto__");
  });

  it("入力で始まる候補を出す", async () => {
    expect(await suggestTerms("aband")).toContain("abandon");
    expect(await suggestTerms("a")).toEqual([]);
  });
});
