import { describe, expect, it } from "vitest";
import { EXAM_MENUS, practicePathOf } from "./exams";

describe("practicePathOf(形式から練習の画面へ)", () => {
  it("メニューにある形式は、そのパスを返す", () => {
    expect(practicePathOf("toeic-part3")).toBe("/listening?type=toeic-part3");
    expect(practicePathOf("toeic-part7")).toBe("/reading/practice?type=toeic-part7");
    expect(practicePathOf("eiken-opinion")).toBe("/writing?type=opinion");
    expect(practicePathOf("toeic-part5")).toBe("/grammar");
    expect(practicePathOf("vocab")).toBe("/vocab");
  });

  it("メニューに無い形式(単語帳など)は undefined", () => {
    expect(practicePathOf("wordbook-choice")).toBeUndefined();
    expect(practicePathOf("no-such-type")).toBeUndefined();
  });

  it("リスニング・読解の形式は、メニューの項目すべてで引ける", () => {
    const types = EXAM_MENUS.flatMap((m) => m.sections.flatMap((s) => s.items))
      .map((i) => new URLSearchParams(i.path.split("?")[1] ?? "").get("type"))
      .filter((t): t is string => t !== null && /^(toeic|eiken)-part\d$|^eiken-(cloze|long)$/.test(t));
    for (const t of types) expect(practicePathOf(t), t).toBeDefined();
  });
});
