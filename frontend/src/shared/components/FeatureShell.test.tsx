// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import FeatureShell from "./FeatureShell";

vi.mock("./Header", () => ({ default: () => <header>ヘッダー</header> }));

afterEach(cleanup);

const open = (props: Partial<Parameters<typeof FeatureShell>[0]> = {}) =>
  render(
    <MemoryRouter>
      <FeatureShell title="単語帳" {...props}>
        <p>中身</p>
      </FeatureShell>
    </MemoryRouter>,
  );

describe("FeatureShell(機能のトップ画面の枠)", () => {
  it("上に「← ホームへ戻る」、題名(h1)、中身の順に出す", () => {
    open();
    expect(screen.getByText("ヘッダー")).toBeTruthy();
    expect(screen.getByRole("link", { name: "← ホームへ戻る" }).getAttribute("href")).toBe("/");
    expect(screen.getByRole("heading", { level: 1, name: "単語帳" })).toBeTruthy();
    expect(screen.getByText("中身")).toBeTruthy();
  });

  it("戻り先と要約を指定できる", () => {
    open({ back: { to: "/wordbook", label: "単語帳" }, summary: "読了 3 / 24章" });
    expect(screen.getByRole("link", { name: "← 単語帳へ戻る" }).getAttribute("href")).toBe("/wordbook");
    expect(screen.getByText("読了 3 / 24章")).toBeTruthy();
  });
});
