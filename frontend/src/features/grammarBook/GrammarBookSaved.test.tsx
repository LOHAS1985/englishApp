// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Chapter } from "../../content/grammarBook/types";
import GrammarBookSaved from "./GrammarBookSaved";
import { resetSavedItemsForTest } from "./savedItems";

vi.mock("../../shared/components/Header", () => ({ default: () => null }));
vi.mock("../../api/grammarBook", () => ({
  fetchSavedItems: vi.fn(async () => [
    { chapterId: "relative", sectionId: "pronoun", heading: "所有格の whose" },
    { chapterId: "relative", sectionId: "pronoun", heading: "主格の who" },
  ]),
  putSavedItem: vi.fn(async () => {}),
}));

const RELATIVE: Chapter = {
  id: "relative",
  no: 19,
  title: "関係詞",
  lead: "関係詞の説明。",
  sections: [
    {
      id: "pronoun",
      title: "関係代名詞",
      intro: "関係代名詞の基本。",
      keywords: [],
      items: [
        { heading: "主格の who", explanation: "人を表す先行詞に使う。", examples: [] },
        { heading: "所有格の whose", explanation: "持ち主を表す。", examples: [] },
      ],
    },
  ],
  summary: [],
  quiz: [],
};

vi.mock("./loadChapter", () => ({ loadChapter: vi.fn(async () => RELATIVE), hasChapter: () => true }));

beforeEach(() => {
  localStorage.clear();
  resetSavedItemsForTest();
});
afterEach(cleanup);

describe("保存した項目の一覧", () => {
  it("本文の順に並べ、見出しを押すと解説と本文へのリンクが出る", async () => {
    render(
      <MemoryRouter>
        <GrammarBookSaved />
      </MemoryRouter>,
    );
    const rows = await screen.findAllByRole("button", { expanded: false });
    expect(rows.map((r) => r.textContent)).toEqual(["▸主格の who", "▸所有格の whose"]);

    await userEvent.click(rows[1]!);

    expect(screen.getByText("持ち主を表す。")).toBeTruthy();
    expect(screen.getByRole("link", { name: "本文で開く →" }).getAttribute("href")).toBe(
      "/grammar-book/relative?section=pronoun&item=1",
    );

    // 外すと一覧から消える
    await userEvent.click(screen.getByRole("button", { name: "「所有格の whose」を保存" }));
    expect(screen.queryByText("持ち主を表す。")).toBeNull();
    expect(screen.getByText("1件")).toBeTruthy();
  });
});
