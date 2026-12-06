import { describe, expect, it } from "vitest";
import { DEFAULT_HOME_SETTINGS, parseHomeSettings } from "./homeSettings";

describe("parseHomeSettings", () => {
  it("初期は今日のメニューを出さない", () => {
    expect(parseHomeSettings(null)).toEqual(DEFAULT_HOME_SETTINGS);
    expect(DEFAULT_HOME_SETTINGS.showTodayMenu).toBe(false);
  });

  it("保存された値を読み、壊れた値は既定に戻す", () => {
    expect(parseHomeSettings(JSON.stringify({ showTodayMenu: true })).showTodayMenu).toBe(true);
    expect(parseHomeSettings("{壊れた")).toEqual(DEFAULT_HOME_SETTINGS);
    expect(parseHomeSettings(JSON.stringify({ showTodayMenu: "yes" }))).toEqual(DEFAULT_HOME_SETTINGS);
  });
});
