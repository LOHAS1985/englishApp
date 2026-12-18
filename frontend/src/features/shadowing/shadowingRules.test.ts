import { describe, expect, it } from "vitest";
import { feedbackLabel, isPassed, maxRecordSeconds } from "./shadowingRules";

describe("シャドーイングの規則", () => {
  it("語の8割以上が合えば言えた判定にする(バックエンドと同じ)", () => {
    expect(isPassed({ correctWords: 8, totalWords: 10 })).toBe(true);
    expect(isPassed({ correctWords: 7, totalWords: 10 })).toBe(false);
    expect(isPassed({ correctWords: 0, totalWords: 0 })).toBe(false);
  });

  it("録音できる長さは、原音の2倍に余裕を足して15〜30秒に収める", () => {
    expect(maxRecordSeconds({ start: 0, end: 1.25 })).toBe(15);
    expect(maxRecordSeconds({ start: 10, end: 18 })).toBe(24);
    expect(maxRecordSeconds({ start: 0, end: 60 })).toBe(30);
  });

  it("AI の点を言葉にする", () => {
    expect(feedbackLabel(4)).toContain("自然");
    expect(feedbackLabel(0)).toContain("ほとんど");
    expect(new Set([0, 1, 2, 3, 4].map(feedbackLabel)).size).toBe(5);
  });
});
