import { describe, expect, it } from "vitest";
import type { ParaphraseQuestion } from "../../api/client";
import { RETRY_AFTER, kindLabel, pickParaphrase, promptOf, splitAtTarget } from "./paraphraseRules";

const q = (id: string, kind: ParaphraseQuestion["kind"] = "word"): ParaphraseQuestion => ({
  id,
  kind,
  difficulty: 3,
  sentence: "Please refrain from smoking.",
  target: kind === "word" ? "refrain from" : null,
  choices: [
    { label: "A", text: "avoid" },
    { label: "B", text: "keep" },
    { label: "C", text: "start" },
    { label: "D", text: "enjoy" },
  ],
  answer: "A",
  explanation: "",
  translation: "",
});

describe("言い換えドリルの出題", () => {
  const all = [q("pp001"), q("pp002"), q("pp003")];

  it("まだ出していない問題から選び、出し切ったら null", () => {
    expect(pickParaphrase(all, new Set(["pp001", "pp003"]), [], 1)?.id).toBe("pp002");
    expect(pickParaphrase(all, new Set(["pp001", "pp002", "pp003"]), [], 1)).toBeNull();
  });

  it("乱数で位置を決める", () => {
    expect(pickParaphrase(all, new Set(), [], 1, () => 0)?.id).toBe("pp001");
    expect(pickParaphrase(all, new Set(), [], 1, () => 0.99)?.id).toBe("pp003");
  });

  it("間違えた問題は、出番になったら先に出し直す(それまでは出さない)", () => {
    const retries = [{ id: "pp002", dueNo: 1 + RETRY_AFTER }];
    expect(pickParaphrase(all, new Set(["pp001", "pp002"]), retries, 2)?.id).toBe("pp003");
    expect(pickParaphrase(all, new Set(["pp001", "pp002", "pp003"]), retries, 1 + RETRY_AFTER)?.id).toBe("pp002");
  });
});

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
