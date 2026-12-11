import { describe, expect, it } from "vitest";
import { parsePart2Block } from "./part2Script";

describe("parsePart2Block", () => {
  it("1問ぶんの台本を、問いかけと3つの応答に分ける", () => {
    expect(parsePart2Block("Woman: Where is it?\nMan: (A) Upstairs.\nMan: (B) At nine.\nMan: (C) Yes.")).toEqual({
      question: "Where is it?",
      choices: ["Upstairs.", "At nine.", "Yes."],
    });
  });

  it("空の台本は null", () => {
    expect(parsePart2Block("")).toBeNull();
  });
});
