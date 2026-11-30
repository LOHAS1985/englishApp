// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { GrammarAnswerResult, GrammarQuestion } from "../../api/client";
import ChoiceQuiz from "./ChoiceQuiz";

vi.mock("./Header", () => ({ default: () => null }));
vi.mock("../shuffle", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../shuffle")>()),
  shuffle: <T,>(items: T[]) => items,
}));

const question = (point?: string): GrammarQuestion => ({
  id: "g0001",
  sentence: "The man ____ called is my boss.",
  choices: [
    { label: "A", text: "who" },
    { label: "B", text: "whom" },
    { label: "C", text: "whose" },
    { label: "D", text: "which" },
  ],
  difficulty: 2,
  point,
});

const result: GrammarAnswerResult = { correct: true, correctChoice: "A", explanation: "主格。", translation: "訳。" };

afterEach(() => {
  cleanup();
  sessionStorage.clear();
});

async function answered(q: GrammarQuestion, bookLink: boolean) {
  sessionStorage.clear(); // 前の問題の保存から続きを出さない
  render(
    <MemoryRouter>
      <ChoiceQuiz fetchQuestion={async () => q} submitAnswer={async () => result} bookLink={bookLink} />
    </MemoryRouter>,
  );
  await screen.findByText(/The man ____ called/);
  await userEvent.setup().keyboard("1");
  await screen.findByText("正解です");
}

describe("解答後の教科書へのリンク", () => {
  it("文法の問題は、文法項目に合う章と節へのリンクを出す", async () => {
    await answered(question("関係代名詞(主格・人)"), true);

    const link = screen.getByRole("link", { name: "この項目の解説を読む →" });
    expect(link.getAttribute("href")).toBe(`/grammar-book/relative?point=${encodeURIComponent("関係代名詞(主格・人)")}`);
  });

  it("語彙の問題・教科書の範囲外の項目・point が無い問題は、リンクを出さない", async () => {
    await answered(question("語彙(動詞)"), true);
    expect(screen.queryByRole("link", { name: /この項目の解説/ })).toBeNull();
    cleanup();

    await answered(question(undefined), true);
    expect(screen.queryByRole("link", { name: /この項目の解説/ })).toBeNull();
    cleanup();

    // 語彙画面(bookLink を渡さない)では、point が「動詞」でも出さない
    await answered(question("動詞(ビジネス)"), false);
    expect(screen.queryByRole("link", { name: /この項目の解説/ })).toBeNull();
  });
});

describe("対応する章がない項目へは、リンクを出さない", () => {
  it("章に対応する項目(品詞)にはリンクする。どの章にも対応しない項目には出さない", async () => {
    await answered(question("品詞(副詞)"), true);
    expect(screen.getByRole("link", { name: "この項目の解説を読む →" }).getAttribute("href")).toBe("/grammar-book/parts-of-speech?point=" + encodeURIComponent("品詞(副詞)"));
    cleanup();

    await answered(question("テスト用の項目"), true);
    expect(screen.queryByRole("link", { name: /この項目の解説/ })).toBeNull();
  });
});

describe("教科書に移って戻ったとき", () => {
  it("解答後に教科書へ移って戻っても、同じ問題・結果のまま続けられる", async () => {
    sessionStorage.clear();
    const fetchQuestion = vi.fn(async () => question("関係代名詞(主格・人)"));
    const ui = () => (
      <MemoryRouter initialEntries={["/grammar"]}>
        <ChoiceQuiz fetchQuestion={fetchQuestion} submitAnswer={async () => result} bookLink />
      </MemoryRouter>
    );
    const first = render(ui());
    await screen.findByText(/The man ____ called/);
    await userEvent.setup().keyboard("1");
    await screen.findByText("正解です");
    first.unmount(); // 教科書の画面へ移る(問題画面が閉じる)

    render(ui()); // 戻ってきて問題画面を開き直す
    await screen.findByText("正解です");
    expect(fetchQuestion).toHaveBeenCalledTimes(3); // 最初の出題・解答後の先読み・戻ったあとの先読み(表示は保存した同じ問題)
    expect(screen.getByText(/The man ____ called/)).toBeTruthy();
    sessionStorage.clear();
  });
});
