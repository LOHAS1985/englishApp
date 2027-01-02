import { describe, expect, it } from "vitest";
import type { MinimalPair } from "../../api/client";
import { audioUrl, buildQuestion, otherSide } from "./minimalPairRules";

const mk = (id: string): MinimalPair => ({
  id,
  category: "l / r",
  a: "light",
  ipaA: "/laɪt/",
  b: "right",
  ipaB: "/raɪt/",
  tipJa: "",
  exampleA: "",
  exampleAJa: "",
  exampleB: "",
  exampleBJa: "",
});
const pairs = [mk("mp001")];

describe("聞き分けの出題", () => {
  it("読み上げる語と選択肢の並びを乱数で決める", () => {
    expect(buildQuestion(pairs[0], () => 0.1)).toMatchObject({ spoken: "a", order: ["a", "b"] });
    expect(buildQuestion(pairs[0], () => 0.9)).toMatchObject({ spoken: "b", order: ["b", "a"] });
  });

  it("音声の URL と反対側", () => {
    expect(audioUrl("mp001", "b", "/englishApp/")).toBe("/englishApp/minimal-pairs/mp001-b.mp3");
    expect(otherSide("a")).toBe("b");
  });
});
