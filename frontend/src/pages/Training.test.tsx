// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("../shared/components/Header", () => ({ default: () => <header>ヘッダー</header> }));

import Training from "./Training";

function Where() {
  return <p data-testid="where">{useLocation().pathname}</p>;
}

const open = () =>
  render(
    <MemoryRouter initialEntries={["/training"]}>
      <Routes>
        <Route path="/training" element={<Training />} />
        <Route path="*" element={<p>移動先</p>} />
      </Routes>
      <Where />
    </MemoryRouter>,
  );

afterEach(cleanup);

describe("トレーニング", () => {
  it("補助の練習を5つ並べ、ホームへ戻るリンクを出す", () => {
    open();
    expect(screen.getByRole("heading", { name: "トレーニング" })).toBeTruthy();
    expect(screen.getAllByRole("button").map((b) => b.querySelector("span")?.textContent)).toEqual([
      "音の聞き分け",
      "ディクテーション",
      "シャドーイング",
      "言い換えドリル",
      "物語",
    ]);
    expect(screen.getByRole("link", { name: "← ホームへ戻る" }).getAttribute("href")).toBe("/");
  });

  it.each([
    ["音の聞き分け", "/minimal-pairs"],
    ["ディクテーション", "/dictation"],
    ["シャドーイング", "/shadowing"],
    ["言い換えドリル", "/paraphrase"],
    ["物語", "/stories"],
  ])("「%s」を押すと %s へ移る", (label, path) => {
    open();
    fireEvent.click(screen.getByRole("button", { name: new RegExp(`^${label}`) }));
    expect(screen.getByTestId("where").textContent).toBe(path);
  });
});
