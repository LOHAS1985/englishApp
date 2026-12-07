import { describe, expect, it } from "vitest";
import { HOME_TABS, parseHomeTab } from "./homeTabs";

describe("parseHomeTab(?tab= の値からタブを決める)", () => {
  it("定義したタブの値はそのまま返す", () => {
    for (const t of HOME_TABS) expect(parseHomeTab(t.id)).toBe(t.id);
  });

  it("無い・不正な値は「学習メニュー」", () => {
    expect(parseHomeTab(null)).toBe("menu");
    expect(parseHomeTab("")).toBe("menu");
    expect(parseHomeTab("other")).toBe("menu");
    expect(parseHomeTab("COUNT")).toBe("menu");
  });

  it("タブは「学習メニュー」「問題数」「今週の学習」の順", () => {
    expect(HOME_TABS.map((t) => t.label)).toEqual(["学習メニュー", "問題数", "今週の学習"]);
  });
});
