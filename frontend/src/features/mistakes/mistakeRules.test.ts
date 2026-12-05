import { describe, expect, it } from "vitest";
import { choiceIndex, latestMistakes } from "./mistakeRules";

const row = (itemId: string, correct: boolean | null, questionNo = 1) => ({ itemId, questionNo, correct });

describe("latestMistakes", () => {
  it("最後に解いたときに間違えた問題だけを、新しい順に返す", () => {
    // 新しい順: g3 を間違え、g2 は最後に正解(以前は間違い)、g1 を間違え
    expect(latestMistakes([row("g3", false), row("g2", true), row("g1", false), row("g2", false)])).toEqual([
      { itemId: "g3", questionNos: [1] },
      { itemId: "g1", questionNos: [1] },
    ]);
  });

  it("セット問題は、最後に間違えた設問の番号をまとめる", () => {
    // 新しい順。r1 の設問2は最後に正解、設問1・3は間違い
    const rows = [row("r1", false, 3), row("r1", true, 2), row("r1", false, 1), row("r1", false, 2), row("r2", true, 1)];
    expect(latestMistakes(rows)).toEqual([{ itemId: "r1", questionNos: [1, 3] }]);
  });

  it("採点の無い記録は見ない", () => {
    expect(latestMistakes([row("s1", null), row("g1", false)])).toEqual([{ itemId: "g1", questionNos: [1] }]);
  });
});

describe("choiceIndex", () => {
  it("記号を選択肢の位置にする", () => {
    expect(choiceIndex("A")).toBe(0);
    expect(choiceIndex(" d")).toBe(3);
  });
});
