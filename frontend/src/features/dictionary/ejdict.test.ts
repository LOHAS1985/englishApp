import { describe, expect, it } from "vitest";
import { groupByPos, pronunciationOf } from "./ejdict";

describe("EJDict の意味の読み取り", () => {
  it("発音記号はアメリカ英語の分を取り出し、日本語の注記は発音記号にしない", () => {
    expect(pronunciationOf("《他》【difə́ːr | 英difɜ́ː】…を延期する")).toBe("difə́ːr");
    expect(pronunciationOf("【米】の用法 / 《C》【rémidi】治療薬")).toBe("rémidi");
    expect(pronunciationOf("run の過去形")).toBeNull();
  });

  it("記号から品詞ごとにまとめ、記号の無い語義は直前の品詞に含める", () => {
    expect(
      groupByPos(["《C》【rémidi】(…の)『治療薬』", "《C》対策", "《C》3つ目", "《他》〈病気など〉を『治療する』", "…を矯正する"]),
    ).toEqual([
      { pos: "名詞", meaningJa: "(…の)治療薬、対策" },
      { pos: "動詞", meaningJa: "〈病気など〉を治療する、…を矯正する" },
    ]);
    expect(groupByPos(["run の過去形"])).toEqual([{ pos: null, meaningJa: "run の過去形" }]);
  });
});
