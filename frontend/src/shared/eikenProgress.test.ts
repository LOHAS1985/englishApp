import { describe, expect, it } from "vitest";
import type { StatsSummary, StudyTotals } from "../api/client";
import { eikenProgress } from "./eikenProgress";

const totals = (sessions: number, correct: number, total: number): StudyTotals => ({ sessions, seconds: 0, correct, total });
const summary = (types: StatsSummary["types"]): StatsSummary => ({
  today: totals(0, 0, 0),
  skills: [],
  types,
  daily: [],
  review: {},
});

describe("英検準1級までの進み具合", () => {
  it("区分ごとに直近30日の正答率・得点率を出し、目安(一次70%・二次60%)と並べる", () => {
    const rows = eikenProgress(
      summary([
        { type: "eiken-cloze", month: totals(2, 5, 6) },
        { type: "eiken-long", month: totals(1, 3, 4) },
        { type: "eiken-opinion", month: totals(2, 22, 32) },
        { type: "eiken-interview-part", month: totals(4, 40, 64) },
        { type: "toeic-part7", month: totals(3, 1, 10) }, // TOEIC は数えない
      ]),
    );
    const by = Object.fromEntries(rows.map((r) => [r.area.key, r]));
    expect(by.reading).toMatchObject({ percent: 80, answered: 10, target: 70 });
    // ライティング・面接は得点率で、解いた数は採点した回数
    expect(by.writing).toMatchObject({ percent: 69, answered: 2, target: 70 });
    expect(by.interview).toMatchObject({ percent: 63, answered: 4, target: 60 });
    expect(by.vocab.percent).toBeNull();
    expect(by.listening.percent).toBeNull();
  });
});
