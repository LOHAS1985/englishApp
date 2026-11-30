// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import MyPage from "./MyPage";

// 各セクションの中身は別のテストで見る。ここではタブの切り替えだけを確かめる
vi.mock("../shared/components/Header", () => ({ default: () => null }));
vi.mock("../api/client", () => ({ fetchWritingHistory: vi.fn(async () => []) }));
vi.mock("../features/level/LevelSection", () => ({ default: () => <p>レベルの中身</p> }));
vi.mock("./StudyStatsSection", () => ({ default: ({ part }: { part: string }) => <p>学習記録:{part}</p> }));
vi.mock("./WeaknessSection", () => ({ default: () => <p>弱点の中身</p> }));
vi.mock("./DifficultySection", () => ({ default: () => <p>難易度の中身</p> }));
vi.mock("./WordbookStatsSection", () => ({ default: () => <p>単語帳の中身</p> }));
vi.mock("../features/mock/MockHistorySection", () => ({ default: () => <p>模試の中身</p> }));
vi.mock("./SpeakingHistorySection", () => ({ default: () => <p>スピーキングの中身</p> }));
vi.mock("./EikenProgressSection", () => ({ default: () => <p>英検の中身</p> }));

afterEach(cleanup);

const renderPage = () =>
  render(
    <MemoryRouter>
      <MyPage />
    </MemoryRouter>,
  );

const tab = (name: string) => screen.getByRole("tab", { name });

describe("学習記録のタブ", () => {
  it("最初は概要のタブで、概要の中身だけを出す", async () => {
    renderPage();

    expect(await screen.findByText("レベルの中身")).toBeTruthy();
    expect(tab("概要").getAttribute("aria-selected")).toBe("true");
    expect(tab("弱点").getAttribute("aria-selected")).toBe("false");
    expect(screen.getByText("学習記録:overview")).toBeTruthy();
    expect(screen.queryByText("弱点の中身")).toBeNull();
    expect(screen.queryByText("スピーキングの中身")).toBeNull();
  });

  it("タブを選ぶと、そのタブの中身に切り替わる", async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByText("レベルの中身");

    await user.click(tab("弱点"));
    expect(screen.getByText("弱点の中身")).toBeTruthy();
    expect(screen.getByText("難易度の中身")).toBeTruthy();
    expect(screen.getByText("学習記録:weak")).toBeTruthy();
    expect(screen.queryByText("レベルの中身")).toBeNull();

    await user.click(tab("履歴"));
    expect(screen.getByText("学習記録:history")).toBeTruthy();
    expect(screen.getByText("スピーキングの中身")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "ライティング履歴" })).toBeTruthy();
    expect(screen.queryByText("弱点の中身")).toBeNull();
  });

  it("単語帳・模試のタブには、その2つを出す", async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByText("レベルの中身");

    await user.click(tab("単語帳・模試"));
    const panel = within(screen.getByRole("tabpanel"));
    expect(panel.getByText("単語帳の中身")).toBeTruthy();
    // TOEIC と英検の模試の履歴
    expect(panel.getAllByText("模試の中身")).toHaveLength(2);
    expect(panel.queryByText("レベルの中身")).toBeNull();
  });
});
