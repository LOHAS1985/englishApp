import { describe, expect, it } from "vitest";
import type { Idiom, IdiomProgress } from "../../api/client";
import { applyAnswer, applyColor, colorOf, pickIdiom, todayJst, type ProgressMap } from "./idiomProgress";

const idiom = (id: string): Idiom => ({
  id,
  phrase: id,
  meaningJa: "意味",
  example: `**${id}**`,
  exampleJa: "",
  category: "句動詞",
  level: "TOEIC",
  difficulty: 1,
});
const row = (id: string, extra: Partial<IdiomProgress>): IdiomProgress => ({
  idiomId: id,
  color: "NONE",
  timesAsked: 1,
  timesCorrect: 1,
  reviewStage: 1,
  nextDueDate: "2026-12-10",
  lastAskedAt: "2026-12-01T00:00:00Z",
  ...extra,
});
const map = (...rows: IdiomProgress[]): ProgressMap => new Map(rows.map((r) => [r.idiomId, r]));
const TODAY = "2026-12-06";

describe("applyAnswer", () => {
  it("間違えたら赤にして翌日に復習する", () => {
    const next = applyAnswer(new Map(), "a", false, TODAY);
    expect(next.get("a")).toMatchObject({ color: "RED", reviewStage: 0, nextDueDate: "2026-12-07", timesAsked: 1, timesCorrect: 0 });
  });

  it("初めての正解は段階1(3日後)から。色は変えない。復習日より前の正解は間隔を進めない", () => {
    const first = applyAnswer(new Map(), "a", true, TODAY);
    expect(first.get("a")).toMatchObject({ color: "NONE", reviewStage: 1, nextDueDate: "2026-12-09" });
    const early = applyAnswer(first, "a", true, "2026-12-07");
    expect(early.get("a")).toMatchObject({ reviewStage: 1, nextDueDate: "2026-12-09", timesCorrect: 2 });
    const due = applyAnswer(first, "a", true, "2026-12-09");
    expect(due.get("a")).toMatchObject({ reviewStage: 2, nextDueDate: "2026-12-16" });
  });

  it("手動の色は正解では変わらず、色の変更は他の状態を残す", () => {
    const blue = applyColor(applyAnswer(new Map(), "a", true, TODAY), "a", "BLUE");
    expect(colorOf(applyAnswer(blue, "a", true, TODAY), "a")).toBe("BLUE");
    expect(blue.get("a")?.reviewStage).toBe(1);
  });
});

describe("pickIdiom", () => {
  const list = ["a", "b", "c"].map(idiom);

  it("出したもの(seen)は出さず、全部出したら null", () => {
    expect(pickIdiom(list, new Map(), new Set(["a", "b", "c"]), TODAY)).toBeNull();
    expect(pickIdiom(list, new Map(), new Set(["a", "b"]), TODAY)?.id).toBe("c");
  });

  it("無色と復習日が来た色付きの両方があれば、9割は無色・1割は色付き", () => {
    const p = map(row("a", { color: "RED", nextDueDate: "2026-12-05" }));
    // 無色(b・c)は未出題(行なし)。乱数 0.5 < 0.9 なら無色から
    expect(["b", "c"]).toContain(pickIdiom(list, p, new Set(), TODAY, () => 0.5)?.id);
    // 乱数 0.95 ≥ 0.9 なら復習日が来た赤
    expect(pickIdiom(list, p, new Set(), TODAY, () => 0.95)?.id).toBe("a");
  });

  it("前回間違えたものは、未出題がある間は約3%、すべて出した後は約15%で出し直す", () => {
    const missed = row("a", { color: "RED", reviewStage: 0 });
    const withUnseen = map(missed);
    expect(pickIdiom(list, withUnseen, new Set(), TODAY, () => 0.029)?.id).toBe("a");
    expect(pickIdiom(list, withUnseen, new Set(), TODAY, () => 0.03)?.id).not.toBe("a");
    const allSeen = map(missed, row("b", {}), row("c", {}));
    expect(pickIdiom(list, allSeen, new Set(), TODAY, () => 0.14)?.id).toBe("a");
    expect(pickIdiom(list, allSeen, new Set(), TODAY, () => 0.15)?.id).not.toBe("a");
    expect(pickIdiom(list, allSeen, new Set(["b", "c"]), TODAY, () => 0.9)?.id).toBe("a");
  });

  it("無色が無ければ、復習日が来た色付きを出す(赤は青より重い)", () => {
    const p = map(
      row("a", { color: "BLUE", nextDueDate: "2026-12-05" }),
      row("b", { color: "RED", nextDueDate: "2026-12-05" }),
      row("c", { color: "BLUE", nextDueDate: "2026-12-20" }),
    );
    // 重み: 青1・赤4 → 乱数 0.5 は(0〜5 のうち 2.5)赤の範囲
    expect(pickIdiom(list, p, new Set(), TODAY, () => 0.5)?.id).toBe("b");
    expect(pickIdiom(list, p, new Set(), TODAY, () => 0.1)?.id).toBe("a");
  });

  it("無色だけで全部出したことがあれば、最後に出したのが古いものを先に出す", () => {
    const p = map(
      row("a", { lastAskedAt: "2026-12-03T00:00:00Z" }),
      row("b", { lastAskedAt: "2026-12-01T00:00:00Z" }),
      row("c", { lastAskedAt: "2026-12-02T00:00:00Z" }),
    );
    expect(pickIdiom(list, p, new Set(), TODAY)?.id).toBe("b");
  });
});

describe("todayJst", () => {
  it("日本時間の日付を返す", () => {
    expect(todayJst(new Date("2026-12-05T16:00:00Z"))).toBe("2026-12-06");
  });
});
