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
  it("TOEICは1つ、英検は一次・二次の日数を出す", () => {
    const { container } = render(
      <>
        <ExamCountdown exam="toeic" today="2026-12-06" />
        <ExamCountdown exam="eiken" today="2026-12-06" />
      </>,
    );
    expect(container.textContent).toContain("あと56日");
    expect(container.textContent).toContain("一次 あと175日");
    expect(container.textContent).toContain("二次 あと210日");
  });

  it("過ぎた試験は「終了」、当日は「今日」", () => {
    const { container } = render(<ExamCountdown exam="toeic" today="2027-01-31" />);
    expect(container.textContent).toBe("今日");
    const eiken = render(<ExamCountdown exam="eiken" today="2027-08-01" />);
    expect(eiken.container.textContent).toBe("一次 終了二次 終了");
  });
});
