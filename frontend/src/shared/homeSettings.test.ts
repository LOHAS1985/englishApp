import { describe, expect, it } from "vitest";
import { DEFAULT_HOME_SETTINGS, daysUntil, parseHomeSettings, todayJstDate } from "./homeSettings";

describe("parseHomeSettings", () => {
  it("初期は今日のメニューを出さず、TOEIC は 2027/1/31", () => {
    expect(parseHomeSettings(null)).toEqual(DEFAULT_HOME_SETTINGS);
    expect(DEFAULT_HOME_SETTINGS.showTodayMenu).toBe(false);
    expect(DEFAULT_HOME_SETTINGS.toeicDate).toBe("2027-01-31");
  });

  it("保存された値を読み、壊れた値は既定に戻す", () => {
    expect(parseHomeSettings(JSON.stringify({ showTodayMenu: true, toeicDate: "2027-02-01" }))).toMatchObject({
      showTodayMenu: true,
      toeicDate: "2027-02-01",
      eikenDate: DEFAULT_HOME_SETTINGS.eikenDate,
    });
    expect(parseHomeSettings("{壊れた")).toEqual(DEFAULT_HOME_SETTINGS);
    expect(parseHomeSettings(JSON.stringify({ toeicDate: "あした", showTodayMenu: "yes" }))).toEqual(DEFAULT_HOME_SETTINGS);
  });
});

describe("daysUntil", () => {
  it("当日は 0、先は正、過ぎたら負", () => {
    expect(daysUntil("2027-01-31", "2027-01-31")).toBe(0);
    expect(daysUntil("2027-01-31", "2026-12-06")).toBe(56);
    expect(daysUntil("2027-01-31", "2027-02-02")).toBe(-2);
  });

  it("今日は日本時間で数える", () => {
    expect(todayJstDate(new Date("2026-12-05T16:00:00Z"))).toBe("2026-12-06");
  });
});
