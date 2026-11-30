import { describe, expect, it } from "vitest";
import type { SpeakingScoreResult } from "../../api/client";
import { officialTotal } from "./officialTotal";

const c = (score: number) => ({ score, feedback: "" });
const result = (official: number, max: number, attitude?: number): SpeakingScoreResult => ({
  content: c(2),
  structure: c(2),
  vocabulary: c(2),
  grammar: c(2),
  betterAnswer: "",
  total: 8,
  official: { score: official, max, feedback: "" },
  attitude: attitude === undefined ? null : c(attitude),
});

describe("英検の配点の合計(目安)", () => {
  it("全パートの配点とアティチュードの平均を足す", () => {
    const byPart = { 1: result(10, 15, 3), 2: result(4, 5, 2), 3: result(3, 5, 2), 4: result(5, 5, 3) };
    // アティチュードは (3+2+2+3)/4 = 2.5 → 3
    expect(officialTotal(byPart, [1, 2, 3, 4])).toEqual({ score: 25, max: 33 });
  });

  it("まだ採点していないパートや、配点の無い結果があれば出さない", () => {
    expect(officialTotal({ 1: result(10, 15, 3) }, [1, 2])).toBeNull();
    const old = { ...result(10, 15), official: null };
    expect(officialTotal({ 1: old, 2: result(4, 5) }, [1, 2])).toBeNull();
  });
});
