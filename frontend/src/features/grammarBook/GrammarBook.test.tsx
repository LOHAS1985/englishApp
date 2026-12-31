// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Chapter } from "../../content/grammarBook/types";
import GrammarBook from "./GrammarBook";
import { loadChapter } from "./loadChapter";

vi.mock("../../shared/components/Header", () => ({ default: () => null }));
vi.mock("../../api/grammarBook", () => ({
  fetchSavedItems: vi.fn(async () => []),
  putSavedItem: vi.fn(async () => {}),
}));
vi.mock("./loadChapter", () => ({
  loadChapter: vi.fn(async () => null),
  hasChapter: (id: string) => id === "relative" || id === "tense",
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

beforeEach(() => localStorage.clear());
afterEach(cleanup);

const renderBook = () =>
  render(
    <MemoryRouter>
      <GrammarBook />
    </MemoryRouter>,
  );

describe("文法の教科書の目次", () => {
  it("24章を目次の順に出し、書かれていない章は準備中にしてリンクにしない", () => {
    renderBook();

    expect(screen.getAllByRole("listitem")).toHaveLength(24);
    const hrefs = screen.getAllByRole("link").map((a) => a.getAttribute("href")).filter((h) => h?.startsWith("/grammar-book/") && h !== "/grammar-book/saved");
    // 先頭は「次に読む章」の帯(いちばん若い、読める章 = 時制)。そのあと目次の行
    expect(hrefs).toEqual(["/grammar-book/tense", "/grammar-book/tense", "/grammar-book/relative"]);
    // 目次の最初は「品詞と語形」、「文」は第2章
    expect(screen.getAllByRole("listitem")[0]?.textContent).toContain("品詞と語形");
    expect(screen.getAllByRole("listitem")[1]?.textContent).toContain("文");
    // 内容がまだ無い章
    expect(screen.queryByRole("link", { name: /品詞と語形/ })).toBeNull();
    expect(screen.getAllByText("準備中")).toHaveLength(22);
  });

  it("5つの部に分け、部ごとの読了数を出す", () => {
    localStorage.setItem("grammarBook.progress", JSON.stringify({ tense: { read: true } }));
    renderBook();
    expect(screen.getAllByRole("region").map((r) => r.getAttribute("aria-label"))).toEqual(["土台", "飾りと比べ", "動詞まわり", "つなぐ", "仕上げ"]);
    const verbs = screen.getByRole("region", { name: "動詞まわり" });
    expect(verbs.textContent).toContain("1/8");
    expect(verbs.querySelectorAll("li")).toHaveLength(8);
  });

  it("読み始めていなければ、読める最初の章を「次に読む章」に出す。しおりがあれば続きから", () => {
    renderBook();
    const hero = screen.getByRole("link", { name: "次に読む: 第11章 時制" });
    expect(hero.getAttribute("href")).toBe("/grammar-book/tense");
    expect(hero.textContent).toContain("読み始める");
    cleanup();

    localStorage.setItem("grammarBook.progress", JSON.stringify({ relative: { bookmark: { page: 3, total: 10 } } }));
    renderBook();
    const resume = screen.getByRole("link", { name: "続きから読む: 第19章 関係詞" });
    expect(resume.getAttribute("href")).toBe("/grammar-book/relative");
    expect(resume.textContent).toContain("続きを読む");
    // 行には、しおりの位置を出す
    expect(screen.getAllByRole("link", { name: /関係詞/ }).some((a) => a.textContent?.includes("しおり 4/10"))).toBe(true);
  });

  it("読める章をすべて読み終えたら、帯の代わりに読了の案内を出す", () => {
    localStorage.setItem("grammarBook.progress", JSON.stringify({ tense: { read: true }, relative: { read: true } }));
    renderBook();
    expect(screen.getByText(/すべての章を読み終えました/)).toBeTruthy();
    expect(screen.queryByRole("link", { name: /^次に読む/ })).toBeNull();
  });

  it("集計: 読了・確認問題の正答率・未読(と準備中)", () => {
    localStorage.setItem(
      "grammarBook.progress",
      JSON.stringify({ relative: { read: true, quizBest: 8, quizTotal: 10 }, tense: { quizBest: 6, quizTotal: 10 } }),
    );
    renderBook();
    const summary = screen.getByText("確認問題の正答率").closest("dl")!;
    expect(summary.textContent).toContain("70%");
    expect(summary.textContent).toContain("準備中 22章");
    expect(summary.textContent).toContain("読了1章");
    expect(summary.textContent).toContain("未読1章");
  });

  it("読了と確認問題の最高得点を出す", () => {
    localStorage.setItem(
      "grammarBook.progress",
      JSON.stringify({ relative: { read: true, quizBest: 8, quizTotal: 10 } }),
    );
    renderBook();

    const row = screen.getByRole("link", { name: /関係詞/ });
    expect(row.textContent).toContain("確認問題 8/10");
    expect(row.textContent).toContain("✓ 読了");
    expect(screen.getByText("読了 1 / 24章")).toBeTruthy();
  });
});

describe("文法の教科書の検索", () => {
  beforeEach(() => {
    vi.mocked(loadChapter).mockImplementation(async (id) => (id === "relative" ? RELATIVE : null));
  });

  it("語を入れると、書けている章の本文から当たった場所を出し、項目のページへのリンクにする", async () => {
    const user = userEvent.setup();
    renderBook();
    await user.type(screen.getByRole("searchbox", { name: "教科書を検索" }), "whose");

    const mark = await screen.findByText("whose", { selector: "mark" });
    expect(mark.closest("a")?.getAttribute("href")).toBe("/grammar-book/relative?section=pronoun&item=1");
    expect(screen.getByText("1件")).toBeTruthy();
    // 検索中は目次を出さない
    expect(screen.queryByText("準備中")).toBeNull();
  });

  it("当たらないときは、そう出す", async () => {
    const user = userEvent.setup();
    renderBook();
    await user.type(screen.getByRole("searchbox", { name: "教科書を検索" }), "zzz");

    expect(await screen.findByText("「zzz」に当たる箇所はありません。")).toBeTruthy();
  });

  it("入力を消すと、目次に戻る", async () => {
    const user = userEvent.setup();
    renderBook();
    const box = screen.getByRole("searchbox", { name: "教科書を検索" });
    await user.type(box, "whose");
    await screen.findByText("whose", { selector: "mark" });

    await user.clear(box);
    expect(screen.getAllByRole("listitem")).toHaveLength(24);
  });
});
