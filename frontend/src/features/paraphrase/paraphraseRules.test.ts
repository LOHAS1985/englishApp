import { describe, expect, it } from "vitest";
import { kindLabel, promptOf, splitAtTarget } from "./paraphraseRules";

describe("言い換えドリルの表示", () => {
  it("下線を引く語句の前・語句・後ろに分ける", () => {
    expect(splitAtTarget("Please refrain from smoking.", "refrain from")).toEqual({
      before: "Please ",
      target: "refrain from",
      after: " smoking.",
    });
  });

  it("語句が無い・見つからないときは全体をそのまま出す", () => {
    expect(splitAtTarget("The whole sentence.", null)).toEqual({ before: "The whole sentence.", target: "", after: "" });
    expect(splitAtTarget("The whole sentence.", "missing")).toEqual({ before: "The whole sentence.", target: "", after: "" });
  });

  it("種類ごとに問いを変える", () => {
    expect(promptOf({ kind: "word" })).toContain("下線");
    expect(promptOf({ kind: "sentence" })).toContain("同じ内容");
    expect(kindLabel("word")).not.toBe(kindLabel("sentence"));
  });
});
