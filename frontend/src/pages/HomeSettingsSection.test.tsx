// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { loadHomeSettings } from "../shared/homeSettings";
import ExamCountdown from "./ExamCountdown";
import HomeSettingsSection from "./HomeSettingsSection";

beforeEach(() => localStorage.clear());
afterEach(cleanup);

describe("ホームの表示の設定", () => {
  it("今日のメニューの表示は初期がオフで、切り替えると保存される", async () => {
    render(<HomeSettingsSection />);
    const box = screen.getByRole("checkbox") as HTMLInputElement;
    expect(box.checked).toBe(false);
    await userEvent.click(box);
    expect(loadHomeSettings().showTodayMenu).toBe(true);
  });

  it("試験日を直せる", async () => {
    render(<HomeSettingsSection />);
    const input = screen.getByLabelText("TOEIC の受験日") as HTMLInputElement;
    fireEvent.change(input, { target: { value: "2027-02-14" } });
    expect(loadHomeSettings().toeicDate).toBe("2027-02-14");
  });
});

describe("試験までの日数", () => {
  it("あと何日かだけを1行で出す。過ぎた試験は実施済み", () => {
    render(
      <ExamCountdown
        settings={{ showTodayMenu: false, toeicDate: "2027-01-31", eikenDate: "2026-12-01" }}
        today="2026-12-06"
      />,
    );
    const list = screen.getByRole("list", { name: "試験までの日数" });
    expect(list.textContent).toContain("TOEIC あと56日");
    expect(list.textContent).toContain("英検準1級 実施済み");
  });
});
