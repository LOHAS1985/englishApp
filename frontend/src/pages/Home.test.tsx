// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// ホームの切り替え(タブ・区分の開閉・試験の選択)だけを確かめる。中身の部品は、それぞれのテストで確かめる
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
        <Route path="/training" element={<p>トレーニングの画面</p>} />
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

  it("学習メニューは、試験対策・語彙・文法・復習・トレーニングの3区分に分け、どのカードも題名だけにそろえる", () => {
    open("/");
    const names = (region: string) =>
      within(screen.getByRole("region", { name: region }))
        .getAllByRole("button")
        .map((b) => b.textContent)
        // 先頭は区分の開閉ボタン(見出し)
        .slice(1);
    expect(names("試験対策").join()).toMatch(/TOEIC.*英検/);
    expect(names("語彙・文法")).toEqual(["単語帳", "イディオム", "文法の教科書"]);
    expect(names("復習・トレーニング")).toEqual(["間違えた問題", "トレーニング"]);
    // 補助の練習はホームに並べず、トレーニングの画面に入れる
    for (const label of ["音の聞き分け", "ディクテーション", "シャドーイング", "言い換えドリル", "物語"]) {
      expect(screen.queryByRole("button", { name: label })).toBeNull();
    }
    // 単語帳・イディオムのカードにも、4択・穴埋め・一覧のボタンは付けない(機能の画面で選ぶ)
    expect(screen.queryByRole("button", { name: "4択" })).toBeNull();
    expect(screen.queryByRole("group")).toBeNull();
  });

  it("区分の見出しを押すと開閉し、閉じた区分は次に開いたときも閉じている", () => {
    open("/");
    const section = () => screen.getByRole("region", { name: "語彙・文法" });
    const toggle = () => within(section()).getByRole("button", { name: "語彙・文法" });
    expect(toggle().getAttribute("aria-expanded")).toBe("true");

    fireEvent.click(toggle());
    expect(toggle().getAttribute("aria-expanded")).toBe("false");
    expect(within(section()).queryByRole("button", { name: "単語帳" })).toBeNull();
    // ほかの区分は開いたまま
    expect(screen.getByRole("button", { name: "トレーニング" })).toBeTruthy();
    cleanup();

    open("/");
    expect(toggle().getAttribute("aria-expanded")).toBe("false");
    expect(within(section()).queryByRole("button", { name: "単語帳" })).toBeNull();

    fireEvent.click(toggle());
    expect(within(section()).getByRole("button", { name: "単語帳" })).toBeTruthy();
  });

  it("トレーニングのカードを押すと、トレーニングの画面へ移る", () => {
    open("/");
    fireEvent.click(screen.getByRole("button", { name: "トレーニング" }));
    expect(screen.getByTestId("where").textContent).toBe("/training");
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
