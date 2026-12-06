// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { DEFAULT_EXAM_DATES, daysBetween, jstToday, loadExamDates, saveExamDates } from "./examDates";

afterEach(() => localStorage.clear());

describe("試験日", () => {
  it("既定は TOEIC 1/31・英検 一次 5/30・二次 7/4", () => {
    expect(DEFAULT_EXAM_DATES).toEqual({ toeic: "2027-01-31", eikenFirst: "2027-05-30", eikenSecond: "2027-07-04" });
  });

  it("日数と、日本時間の今日", () => {
    expect(daysBetween("2026-12-06", "2027-01-31")).toBe(56);
    expect(daysBetween("2027-02-01", "2027-01-31")).toBe(-1);
    expect(jstToday(Date.parse("2026-12-05T15:00:00Z"))).toBe("2026-12-06");
  });

  it("保存した日付を読み、壊れた値や削除では既定に戻す", () => {
    saveExamDates({ ...DEFAULT_EXAM_DATES, toeic: "2027-02-14" });
    expect(loadExamDates().toeic).toBe("2027-02-14");
    localStorage.setItem("englishApp.examDates", JSON.stringify({ toeic: "あした" }));
    expect(loadExamDates()).toEqual(DEFAULT_EXAM_DATES);
    saveExamDates(null);
    expect(loadExamDates()).toEqual(DEFAULT_EXAM_DATES);
  });
});
