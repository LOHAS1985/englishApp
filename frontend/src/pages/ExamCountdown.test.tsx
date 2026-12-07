// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { beforeEach, afterEach, describe, expect, it } from "vitest";
import ExamCountdown from "./ExamCountdown";

beforeEach(() => localStorage.clear());
afterEach(cleanup);

describe("試験までの日数(ExamCountdown)", () => {
  it("TOEIC は既定の試験日(2027-01-31)までの日数を出す", () => {
    const { container } = render(<ExamCountdown exam="toeic" today="2027-01-01" />);
    expect(container.textContent).toBe("あと30日");
  });

  it("英検は一次・二次の日数を並べる", () => {
    const { container } = render(<ExamCountdown exam="eiken" today="2027-05-29" />);
    expect(container.textContent).toBe("一次 あと1日二次 あと36日");
  });

  it("当日は「今日」、過ぎたら「終了」", () => {
    const { container } = render(<ExamCountdown exam="eiken" today="2027-05-30" />);
    expect(container.textContent).toBe("一次 今日二次 あと35日");
    cleanup();
    const after = render(<ExamCountdown exam="toeic" today="2027-02-01" />);
    expect(after.container.textContent).toBe("終了");
  });

  it("マイページで変えた試験日(端末に保存)を使う。壊れた値は既定に戻す", () => {
    localStorage.setItem(
      "englishApp.examDates",
      JSON.stringify({ toeic: "2027-02-10", eikenFirst: "bad", eikenSecond: "2027-08-01" }),
    );
    render(<ExamCountdown exam="toeic" today="2027-02-01" />);
    expect(screen.getByText("あと9日")).toBeTruthy();
    cleanup();
    const eiken = render(<ExamCountdown exam="eiken" today="2027-05-29" />);
    // 一次は壊れた値なので既定(2027-05-30)、二次は保存した値(2027-08-01)
    expect(eiken.container.textContent).toBe("一次 あと1日二次 あと64日");
  });
});
