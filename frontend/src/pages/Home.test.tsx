// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// ホームの切り替え(タブ・試験の選択)だけを確かめる。中身の部品は、それぞれのテストで確かめる
vi.mock("../api/client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../api/client")>()),
  wakeUpServer: vi.fn(),
}));
vi.mock("../shared/components/Header", () => ({ default: () => <header>ヘッダー</header> }));
vi.mock("./TodayMenuSection", () => ({ default: () => <section aria-label="今日のメニュー">今日のメニュー</section> }));
vi.mock("./WeeklyStatsSection", () => ({ default: () => <section aria-label="今週の学習">今週の学習の中身</section> }));
vi.mock("./QuestionCountBlock", () => ({ default: ({ title }: { title: string }) => <div>{title}の問題数</div> }));
vi.mock("./ExamCountdown", () => ({ default: () => null }));
vi.mock("./ColorSummary", () => ({
  ColorCountBlock: ({ title }: { title: string }) => <div>{title}の語数</div>,
  IdiomSummaryLine: () => null,
  WordbookSummaryLine: () => null,
}));

import Home from "./Home";

/** 今の URL(パスと検索部分)を画面に出す。タブを切り替えたあとの URL を確かめる */
function Where() {
  const l = useLocation();
  return <p data-testid="where">{l.pathname + l.search}</p>;
}

const open = (url: string) =>
  render(
    <MemoryRouter initialEntries={[url]}>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/toeic" element={<p>TOEICのメニュー画面</p>} />
        <Route path="/eiken" element={<p>英検のメニュー画面</p>} />
      </Routes>
      <Where />
    </MemoryRouter>,
  );

beforeEach(() => localStorage.clear());
afterEach(cleanup);

describe("ホーム", () => {
  it("既定は「学習メニュー」。問題数・今週の学習は出さない", () => {
    open("/");
    expect(screen.getByRole("region", { name: "学習メニュー" })).toBeTruthy();
    expect(screen.queryByRole("region", { name: "問題数" })).toBeNull();
    expect(screen.queryByText("今週の学習の中身")).toBeNull();
    expect(screen.getByRole("tab", { name: "学習メニュー" }).getAttribute("aria-selected")).toBe("true");
  });

  it("学習メニューは、試験対策・語彙・文法・耳の練習に分け、間違えた問題と物語は区分に入れない", () => {
    open("/");
    const names = (region: string) =>
      within(screen.getByRole("region", { name: region }))
        .getAllByRole("button")
        .map((b) => b.textContent);
    expect(names("試験対策").join()).toMatch(/TOEIC.*英検/);
    expect(within(screen.getByRole("group", { name: "単語帳" })).getByRole("button", { name: "4択" })).toBeTruthy();
    expect(within(screen.getByRole("region", { name: "語彙・文法" })).getByRole("button", { name: "文法の教科書" })).toBeTruthy();
    expect(names("耳の練習")).toEqual(["音の聞き分け", "ディクテーション", "シャドーイング"]);
    // 区分に入れないカードは、見出しなしで末尾に並ぶ
    const all = screen.getAllByRole("button").map((b) => b.textContent);
    expect(all.slice(-2)).toEqual(["間違えた問題", "物語"]);
    for (const region of ["試験対策", "語彙・文法", "耳の練習"]) {
      expect(within(screen.getByRole("region", { name: region })).queryByRole("button", { name: /物語|間違えた問題/ })).toBeNull();
    }
  });

  it("?tab=count は問題数、?tab=week は今週の学習を開く。不正な値は学習メニュー", () => {
    open("/?tab=count");
    expect(screen.getByRole("region", { name: "問題数" })).toBeTruthy();
    expect(screen.getByText("TOEICの問題数")).toBeTruthy();
    expect(screen.getByText("単語帳の語数")).toBeTruthy();
    expect(screen.queryByRole("region", { name: "学習メニュー" })).toBeNull();
    cleanup();

    open("/?tab=week");
    expect(screen.getByText("今週の学習の中身")).toBeTruthy();
    cleanup();

    open("/?tab=other");
    expect(screen.getByRole("region", { name: "学習メニュー" })).toBeTruthy();
  });

  it("タブを押すと切り替わり、URL に残る(学習メニューに戻すと外れる)", () => {
    open("/");
    fireEvent.click(screen.getByRole("tab", { name: "問題数" }));
    expect(screen.getByTestId("where").textContent).toBe("/?tab=count");
    expect(screen.getByRole("region", { name: "問題数" })).toBeTruthy();

    fireEvent.click(screen.getByRole("tab", { name: "今週の学習" }));
    expect(screen.getByTestId("where").textContent).toBe("/?tab=week");

    fireEvent.click(screen.getByRole("tab", { name: "学習メニュー" }));
    expect(screen.getByTestId("where").textContent).toBe("/");
    expect(screen.getByRole("region", { name: "学習メニュー" })).toBeTruthy();
  });

  it("今日のメニューは、設定で表示にしたときだけ、タブの上に出る", () => {
    open("/");
    expect(screen.queryByRole("region", { name: "今日のメニュー" })).toBeNull();
    cleanup();

    localStorage.setItem("homeSettings", JSON.stringify({ showTodayMenu: true }));
    open("/?tab=week");
    expect(screen.getByRole("region", { name: "今日のメニュー" })).toBeTruthy();
    expect(screen.getByText("今週の学習の中身")).toBeTruthy();
  });

  it("試験のカードを押すと、その試験のメニューの画面(/toeic)へ移る", () => {
    open("/");
    fireEvent.click(screen.getByRole("button", { name: /^TOEIC/ }));
    expect(screen.getByTestId("where").textContent).toBe("/toeic");
    expect(screen.getByText("TOEICのメニュー画面")).toBeTruthy();
  });

  it("以前の /?exam=eiken は、英検のメニューの画面(/eiken)へ移す", () => {
    open("/?exam=eiken");
    expect(screen.getByTestId("where").textContent).toBe("/eiken");
    expect(screen.getByText("英検のメニュー画面")).toBeTruthy();
  });
});
