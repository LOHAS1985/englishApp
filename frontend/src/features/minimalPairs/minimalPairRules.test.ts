import { describe, expect, it } from "vitest";
import type { MinimalPair } from "../../api/client";
import { audioUrl, buildQuestion, otherSide, pickPair } from "./minimalPairRules";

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
const pairs = [mk("mp001"), mk("mp002"), mk("mp003")];

describe("聞き分けの出題", () => {
  it("読み上げる語と選択肢の並びを乱数で決める", () => {
    expect(buildQuestion(pairs[0], () => 0.1)).toMatchObject({ spoken: "a", order: ["a", "b"] });
    expect(buildQuestion(pairs[0], () => 0.9)).toMatchObject({ spoken: "b", order: ["b", "a"] });
  });

  it("まだ出していないペアから選び、出し切ったら null", () => {
    expect(pickPair(pairs, new Set(["mp001", "mp003"]), [], 3)?.id).toBe("mp002");
    expect(pickPair(pairs, new Set(["mp001", "mp002", "mp003"]), [], 4)).toBeNull();
  });

  it("間違えたペアは、出番が来たら先に出し直す(出番の前は出さない)", () => {
    const retries = [{ pairId: "mp001", dueNo: 5 }];
    const seen = new Set(["mp001", "mp002"]);
    expect(pickPair(pairs, seen, retries, 4)?.id).toBe("mp003");
    expect(pickPair(pairs, seen, retries, 5)?.id).toBe("mp001");
  });

  it("音声の URL と反対側", () => {
    expect(audioUrl("mp001", "b", "/englishApp/")).toBe("/englishApp/minimal-pairs/mp001-b.mp3");
    expect(otherSide("a")).toBe("b");
  });
});
