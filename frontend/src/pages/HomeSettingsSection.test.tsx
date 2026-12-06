// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { DEFAULT_EXAM_DATES, loadExamDates } from "../shared/examDates";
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

  it("試験日を直せて、初期の日付に戻せる", async () => {
    render(<HomeSettingsSection />);
    fireEvent.change(screen.getByLabelText("TOEIC の受験日"), { target: { value: "2027-02-14" } });
    expect(loadExamDates().toeic).toBe("2027-02-14");
    await userEvent.click(screen.getByRole("button", { name: /初期の日付.*に戻す/ }));
    expect(loadExamDates()).toEqual(DEFAULT_EXAM_DATES);
    expect((screen.getByLabelText("TOEIC の受験日") as HTMLInputElement).value).toBe("2027-01-31");
  });
});

describe("試験までの日数", () => {
  it("TOEIC・英検の一次・二次を横並びで、日数だけ出す", () => {
    render(<ExamCountdown today="2026-12-06" />);
    const list = screen.getByRole("list", { name: "試験までの日数" });
    expect(list.querySelectorAll("li")).toHaveLength(3);
    expect(list.textContent).toContain("TOEICあと56日");
    expect(list.textContent).toContain("英検 一次あと175日");
    expect(list.textContent).toContain("英検 二次あと210日");
  });

  it("過ぎた試験は「終了」、当日は「今日」", () => {
    render(<ExamCountdown today="2027-01-31" />);
    const text = screen.getByRole("list", { name: "試験までの日数" }).textContent;
    expect(text).toContain("TOEIC今日");
    render(<ExamCountdown today="2027-08-01" />);
    expect(screen.getAllByRole("list", { name: "試験までの日数" })[1].textContent).toContain("終了");
  });
});
