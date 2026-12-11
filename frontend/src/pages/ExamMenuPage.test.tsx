// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../api/client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../api/client")>()),
  wakeUpServer: vi.fn(),
}));
vi.mock("../shared/components/Header", () => ({ default: () => <header>ヘッダー</header> }));
vi.mock("./ExamCountdown", () => ({ default: () => <span>あと100日</span> }));

import ExamMenuPage from "./ExamMenuPage";

function Where() {
  const l = useLocation();
  return <p data-testid="where">{l.pathname + l.search}</p>;
}

const open = (exam: "toeic" | "eiken") =>
  render(
    <MemoryRouter initialEntries={["/x"]}>
      <Routes>
        <Route path="/x" element={<ExamMenuPage exam={exam} />} />
        <Route path="*" element={<p>別の画面</p>} />
      </Routes>
      <Where />
    </MemoryRouter>,
  );

beforeEach(() => localStorage.clear());
afterEach(cleanup);

describe("試験のメニュー(/toeic・/eiken)", () => {
  it("題名・試験までの日数・戻るリンク・技能ごとのパートを出す", () => {
    open("toeic");
    expect(screen.getByRole("heading", { level: 1, name: "TOEIC" })).toBeTruthy();
    expect(screen.getByText("あと100日")).toBeTruthy();
    expect(screen.getByRole("link", { name: "← ホームへ戻る" }).getAttribute("href")).toBe("/");
    expect(screen.getByRole("heading", { level: 2, name: "リスニング" })).toBeTruthy();
    expect(screen.getByText("Part 5 短文穴埋め")).toBeTruthy();
  });

  it("パートを押すと、その問題画面へ移る", async () => {
    open("toeic");
    await userEvent.setup().click(screen.getByRole("button", { name: /Part 5 短文穴埋め/ }));
    expect(screen.getByTestId("where").textContent).toMatch(/^\/grammar/);
  });

  it("英検のメニューには、英検のパートを出す", () => {
    open("eiken");
    expect(screen.getByRole("heading", { level: 1, name: /英検/ })).toBeTruthy();
  });
});
