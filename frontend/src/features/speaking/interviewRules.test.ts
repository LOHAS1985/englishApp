import { describe, expect, it } from "vitest";
import type { SpeakingScoreResult, SpeakingSet } from "../../api/client";
import { mockTotal, partLabel, partsOf, passedByGuide } from "./interviewRules";

const result = (official: number | null, max: number, attitude: number | null): SpeakingScoreResult => {
  const c = { score: 3, feedback: "" };
  return {
    content: c,
    structure: c,
    vocabulary: c,
    grammar: c,
    betterAnswer: "",
    total: 12,
    official: official === null ? null : { score: official, max, feedback: "" },
    attitude: attitude === null ? null : { score: attitude, feedback: "" },
  };
};

describe("パートの並びと名前", () => {
  it("ナレーションのあとに質疑応答の質問番号が続く", () => {
    const set = { questions: [{ no: 2 }, { no: 3 }, { no: 4 }] } as SpeakingSet;
    expect(partsOf(set)).toEqual([1, 2, 3, 4]);
    expect(partLabel(1)).toBe("ナレーション");
    expect(partLabel(3)).toBe("質疑応答 No.2");
  });
});

describe("mockTotal", () => {
  const parts = [1, 2, 3, 4];

  it("全パートを採点できたら、配点の合計+アティチュード(平均を四捨五入)で、満点は 33点", () => {
    const total = mockTotal(
      { 1: result(12, 15, 3), 2: result(4, 5, 2), 3: result(3, 5, 2), 4: result(5, 5, 3) },
      parts,
      parts,
    );
    // 12+4+3+5 + 平均(3,2,2,3)=2.5 → 3
    expect(total).toEqual({ score: 27, max: 33, complete: true });
  });

  it("未回答のパートは 0点で、満点には含める(確定はする)", () => {
    const total = mockTotal({ 1: result(12, 15, 3) }, parts, [1]);
    expect(total).toEqual({ score: 15, max: 33, complete: true });
  });

  it("答えたのに採点できなかったパートがあると、確定しない", () => {
    const total = mockTotal({ 1: result(12, 15, 3) }, parts, [1, 2]);
    expect(total.complete).toBe(false);
  });

  it("配点の目安が付かなかったパートも、確定しない", () => {
    expect(mockTotal({ 1: result(null, 0, null) }, [1], [1]).complete).toBe(false);
  });
});

describe("合格ラインの目安", () => {
  it("満点の 60% 以上で超えたとする", () => {
    expect(passedByGuide({ score: 20, max: 33, complete: true })).toBe(true);
    expect(passedByGuide({ score: 19, max: 33, complete: true })).toBe(false);
  });
});
