import { describe, expect, it } from "vitest";
import { formatClock, READING_SECONDS_PER_QUESTION, remainingOf, timeLimitSeconds } from "./timedPractice";

describe("時間制限モードの計算", () => {
  it("制限時間は設問数に 1 問あたりの秒数をかけたもの", () => {
    expect(timeLimitSeconds(4, READING_SECONDS_PER_QUESTION)).toBe(180);
    expect(timeLimitSeconds(0, READING_SECONDS_PER_QUESTION)).toBe(0);
  });

  it("読解の目安は、本番の 75 分・100 問を 1 問あたりに直した 45 秒", () => {
    expect((75 * 60) / 100).toBe(READING_SECONDS_PER_QUESTION);
  });

  it("秒は m:ss で表す", () => {
    expect(formatClock(0)).toBe("0:00");
    expect(formatClock(9)).toBe("0:09");
    expect(formatClock(75)).toBe("1:15");
    expect(formatClock(-3)).toBe("0:00");
  });

  it("制限内は残り、過ぎたら超過を出す(超過は止めない)", () => {
    expect(remainingOf(180, 60)).toEqual({ text: "残り 2:00", over: false });
    expect(remainingOf(180, 180)).toEqual({ text: "残り 0:00", over: false });
    expect(remainingOf(180, 200)).toEqual({ text: "超過 0:20", over: true });
  });
});
