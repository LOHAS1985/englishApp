// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as api from "../../api/client";
import type { Idiom } from "../../api/client";
import { resetSeen } from "../../shared/sessionSeen";
import IdiomFill from "./IdiomFill";

vi.mock("../../shared/components/Header", () => ({ default: () => null }));
vi.mock("../../api/client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../api/client")>()),
  loadIdioms: vi.fn(),
  recordIdiomFill: vi.fn(),
  fetchIdiomProgress: vi.fn(),
  fetchMyIdioms: vi.fn(async () => []),
  setIdiomColor: vi.fn(),
}));

const one: Idiom = {
  id: "i003",
  phrase: "come up with",
  meaningJa: "〜を思いつく",
  example: "The team **came up with** a new idea.",
  exampleJa: "チームは新しい案を思いついた。",
  category: "句動詞",
  level: "TOEIC",
  difficulty: 2,
};

beforeEach(() => {
  localStorage.clear();
  vi.mocked(api.fetchIdiomProgress).mockResolvedValue([]);
  vi.mocked(api.setIdiomColor).mockResolvedValue({} as never);
  resetSeen();
  vi.mocked(api.loadIdioms).mockReset().mockResolvedValue([one]);
  vi.mocked(api.recordIdiomFill).mockReset();
});
afterEach(cleanup);

const open = () =>
  render(
    <MemoryRouter>
      <IdiomFill />
    </MemoryRouter>,
  );

describe("イディオムの穴埋め", () => {
  it("例文の語句を空欄にして訳とヒントを出し、活用形で答えると正解になり記録を送る", async () => {
    open();
    expect(await screen.findByText("チームは新しい案を思いついた。")).toBeTruthy();
    expect(screen.queryByText("came up with")).toBeNull();
    expect(screen.getByText("c___ u_ w___")).toBeTruthy();
    // 水準(単語帳と同じ点数の目安)を、問題の番号の横に出す
    expect(screen.getByText("730点")).toBeTruthy();

    const user = userEvent.setup();
    await user.type(screen.getByRole("textbox", { name: "空欄に入る語句" }), "came up with");
    await user.click(screen.getByRole("button", { name: "回答" }));

    expect(screen.getByText("✓ 正解")).toBeTruthy();
    expect(vi.mocked(api.recordIdiomFill)).toHaveBeenCalledWith("i003", "came up with", expect.any(Number));
    expect(screen.getByRole("button", { name: "次の問題" })).toBeTruthy();
  });

  it("原形で答えると不正解になり、赤が選ばれ、色を付け直せる", async () => {
    open();
    const user = userEvent.setup();
    await user.type(await screen.findByRole("textbox", { name: "空欄に入る語句" }), "come up with");
    await user.click(screen.getByRole("button", { name: "回答" }));

    expect(screen.getByText("✗ 不正解")).toBeTruthy();
    expect(screen.getByRole("button", { name: "赤(苦手)" }).getAttribute("aria-pressed")).toBe("true");
    await user.click(screen.getByRole("button", { name: "青(覚えた)" }));
    expect(screen.getByRole("button", { name: "青(覚えた)" }).getAttribute("aria-pressed")).toBe("true");
    expect(vi.mocked(api.setIdiomColor)).toHaveBeenCalledWith("i003", "BLUE");
  });

  it("答えを見ると空の答えで記録し、「不正解」とは出さず正解の語句だけを出す", async () => {
    open();
    await userEvent.setup().click(await screen.findByRole("button", { name: "答えを見る" }));

    expect(screen.queryByText("✗ 不正解")).toBeNull();
    expect(screen.queryByText("✓ 正解")).toBeNull();
    expect(vi.mocked(api.recordIdiomFill)).toHaveBeenCalledWith("i003", "", expect.any(Number));
  });

  it("何も入力していない入力欄で Enter を押すと答えを見る。入力があれば回答する", async () => {
    open();
    const user = userEvent.setup();
    const box = await screen.findByRole("textbox", { name: "空欄に入る語句" });
    await user.type(box, "came up with{Enter}");
    expect(vi.mocked(api.recordIdiomFill)).toHaveBeenCalledWith("i003", "came up with", expect.any(Number));
    expect(screen.getByText("✓ 正解")).toBeTruthy();
  });

  it("空の入力欄で Enter を押すと、不正解とは出さず答えを出す", async () => {
    open();
    const user = userEvent.setup();
    await user.click(await screen.findByRole("textbox", { name: "空欄に入る語句" }));
    await user.keyboard("{Enter}");

    expect(vi.mocked(api.recordIdiomFill)).toHaveBeenCalledWith("i003", "", expect.any(Number));
    expect(screen.queryByText("✗ 不正解")).toBeNull();
    expect(screen.getByRole("button", { name: "次の問題" })).toBeTruthy();
  });

  it("出せるイディオムをすべて出したら、ホームに戻るよう案内する", async () => {
    open();
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "答えを見る" }));
    await user.click(screen.getByRole("button", { name: "次の問題" }));

    expect(screen.getByText(/ホームに戻るまでにすべて出しました/)).toBeTruthy();
  });

  it("解答後は 1〜4 で色を切り替える(解答前の入力欄では数字をそのまま入力する)", async () => {
    open();
    const user = userEvent.setup();
    const box = await screen.findByRole("textbox", { name: "空欄に入る語句" });
    await user.type(box, "2");
    expect((box as HTMLInputElement).value).toBe("2");
    expect(vi.mocked(api.setIdiomColor)).not.toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: "答えを見る" }));
    await user.keyboard("4");
    expect(screen.getByRole("button", { name: "青(覚えた)" }).getAttribute("aria-pressed")).toBe("true");
    expect(vi.mocked(api.setIdiomColor)).toHaveBeenLastCalledWith("i003", "BLUE");
  });
});
