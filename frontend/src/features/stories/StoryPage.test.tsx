// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("../../shared/components/Header", () => ({ default: () => <header>ヘッダー</header> }));

import StoryPage from "./StoryPage";

afterEach(cleanup);

const open = (back?: { to: string; label: string }) =>
  render(
    <MemoryRouter>
      <StoryPage back={back}>
        <p>物語の本文</p>
      </StoryPage>
    </MemoryRouter>,
  );

describe("物語の画面の枠(StoryPage)", () => {
  it("ヘッダーと本文を出し、下に重ねた「ホームに戻る」は出さない(戻りは上のリンクだけ)", () => {
    open();
    expect(screen.getByText("ヘッダー")).toBeTruthy();
    expect(screen.getByText("物語の本文")).toBeTruthy();
    expect(screen.queryByRole("link", { name: "ホームに戻る" })).toBeNull();
  });

  it("戻りの指定があれば、その行き先とラベルのリンクを出す。無ければ出さない", () => {
    open({ to: "/stories", label: "物語の一覧" });
    expect(screen.getByRole("link", { name: "← 物語の一覧へ戻る" }).getAttribute("href")).toBe("/stories");
    cleanup();

    open();
    expect(screen.queryByRole("link", { name: /^←/ })).toBeNull();
  });
});
