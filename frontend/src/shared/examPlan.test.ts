// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import {
  DEFAULT_EXAM_DATES,
  addDays,
  buildExamPlan,
  daysBetween,
  jstToday,
  loadExamDates,
  phaseOf,
  saveExamDates,
} from "./examPlan";

/** 日付に依存する計画のテスト用(冬の試験の日程)。既定の試験日は利用者の予定で変わるため、別に持つ */
const TEST_DATES = { toeic: "2027-01-24", eikenFirst: "2027-01-24", eikenSecond: "2027-02-28" };

const ids = (today: string, mocks?: { toeic: string[]; eiken: string[] }) =>
  buildExamPlan(today, TEST_DATES, mocks).events.map((e) => e.id);

afterEach(() => localStorage.clear());

describe("日付の計算", () => {
  it("日本時間の今日を返す(UTC の 15:00 以降は翌日)", () => {
    expect(jstToday(Date.parse("2026-12-05T14:59:00Z"))).toBe("2026-12-05");
    expect(jstToday(Date.parse("2026-12-05T15:00:00Z"))).toBe("2026-12-06");
  });

  it("日数と、日付の足し算", () => {
    expect(daysBetween("2026-12-05", "2027-01-24")).toBe(50);
    expect(addDays("2027-01-24", -28)).toBe("2026-12-27");
  });
});

describe("今の時期", () => {
  it("筆記の試験の4週間より前は弱点の強化、4週間以内は模試、1週間以内は総仕上げ", () => {
    expect(phaseOf("2026-12-05", TEST_DATES).id).toBe("build");
    expect(phaseOf("2026-12-27", TEST_DATES).id).toBe("mock");
    expect(phaseOf("2027-01-17", TEST_DATES).id).toBe("final");
    expect(phaseOf("2027-01-24", TEST_DATES).id).toBe("final");
  });

  it("筆記が終わったら英検二次の対策、二次も終わったら終わり", () => {
    expect(phaseOf("2027-01-25", TEST_DATES).id).toBe("second");
    expect(phaseOf("2027-02-28", TEST_DATES).id).toBe("second");
    expect(phaseOf("2027-03-01", TEST_DATES).id).toBe("done");
  });

  it("TOEIC と英検の日が違うときは、近い方の試験で決める", () => {
    const dates = { ...TEST_DATES, toeic: "2027-02-14" };
    expect(phaseOf("2027-01-20", dates).id).toBe("final");
    expect(phaseOf("2027-01-25", dates).id).toBe("mock");
  });
});

describe("予定", () => {
  it("公式の日程の申込締切・模試・試験・結果を日付順に並べる(締切は同じ日の模試・試験より先)", () => {
    expect(ids("2026-12-05")).toEqual([
      "toeic-apply",
      "eiken-apply",
      "eiken-mock-1",
      "toeic-mock-1",
      "eiken-mock-2",
      "toeic-mock-2",
      "eiken-first",
      "toeic-exam",
      "toeic-result",
      "eiken-result",
      "eiken-second",
      "eiken2-result",
    ]);
  });

  it("過ぎた予定は出さない", () => {
    expect(ids("2027-01-25")).toEqual(["toeic-result", "eiken-result", "eiken-second", "eiken2-result"]);
  });

  it("4週間前から試験の前日までに解いた模試の回数で、1回目・2回目を済みにする", () => {
    const plan = buildExamPlan("2027-01-10", TEST_DATES, {
      toeic: ["2026-12-20", "2027-01-03"],
      eiken: ["2027-01-03", "2027-01-09"],
    });
    const done = (id: string) => plan.events.find((e) => e.id === id)?.done;
    // 12/20 は4週間前(12/27)より前なので数えない
    expect(done("toeic-mock-2")).toBe(false);
    expect(done("eiken-mock-2")).toBe(true);
    expect(plan.events.find((e) => e.id === "toeic-mock-2")?.path).toBe("/mock");
    expect(plan.events.find((e) => e.id === "eiken-mock-2")?.path).toBe("/mock/eiken");
  });

  it("公式の日程に無い試験日に変えたら、締切と結果は出さない", () => {
    const plan = buildExamPlan("2026-12-05", { ...TEST_DATES, toeic: "2027-03-14" });
    expect(plan.events.map((e) => e.id)).not.toContain("toeic-apply");
    expect(plan.events.map((e) => e.id)).not.toContain("toeic-result");
  });

  it("公式の別の回(TOEIC 2/14)に変えたら、その回の締切を出す", () => {
    const plan = buildExamPlan("2026-12-05", { ...TEST_DATES, toeic: "2027-02-14" });
    expect(plan.events.find((e) => e.id === "toeic-apply")?.date).toBe("2027-01-07");
  });
});

describe("試験日の保存", () => {
  it("保存が無ければ公式の日程、保存したらその日付、壊れた値は公式の日程に戻す", () => {
    expect(loadExamDates()).toEqual(DEFAULT_EXAM_DATES);
    saveExamDates({ ...DEFAULT_EXAM_DATES, toeic: "2027-02-14" });
    expect(loadExamDates().toeic).toBe("2027-02-14");
    localStorage.setItem("englishApp.examDates", JSON.stringify({ toeic: "1/24" }));
    expect(loadExamDates()).toEqual(DEFAULT_EXAM_DATES);
    saveExamDates(null);
    expect(loadExamDates()).toEqual(DEFAULT_EXAM_DATES);
  });
});
