// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as api from "../../api/client";
import type { Idiom } from "../../api/client";
import Idioms from "./Idioms";

vi.mock("../../shared/components/Header", () => ({ default: () => null }));
vi.mock("../../api/client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../api/client")>()),
  loadIdioms: vi.fn(),
}));

const list: Idiom[] = [
  { id: "i001", phrase: "follow up on", meaningJa: "〜のフォローをする", example: "I will follow up on the order.", exampleJa: "注文の件を追って確認します。", category: "ビジネス", level: "TOEIC" },
  { id: "i002", phrase: "put up with", meaningJa: "〜を我慢する", example: "I can't put up with the noise.", exampleJa: "その騒音には我慢できない。", category: "句動詞", level: "英検準1級" },
];

beforeEach(() => vi.mocked(api.loadIdioms).mockReset().mockResolvedValue(list));
afterEach(cleanup);

const open = () =>
  render(
    <MemoryRouter>
      <Idioms />
    </MemoryRouter>,
  );

describe("イディオムの一覧", () => {
  it("語句・意味・例文を出し、日本語訳は押すまで隠す", async () => {
    open();
    expect(await screen.findByText("follow up on")).toBeTruthy();
    expect(screen.getByText("I will follow up on the order.")).toBeTruthy();
    expect(screen.queryByText("注文の件を追って確認します。")).toBeNull();
    await userEvent.setup().click(screen.getAllByRole("button", { name: "訳を見る" })[0]);
    expect(screen.getByText("注文の件を追って確認します。")).toBeTruthy();
  });

  it("検索と試験での絞り込みができ、4択の練習へのリンクがある", async () => {
    open();
    await screen.findByText("follow up on");
    const user = userEvent.setup();
    await user.type(screen.getByRole("searchbox", { name: "イディオムを探す" }), "我慢");
    expect(screen.queryByText("follow up on")).toBeNull();
    expect(screen.getByText("put up with")).toBeTruthy();
    await user.clear(screen.getByRole("searchbox"));
    await user.click(screen.getByRole("button", { name: "TOEIC" }));
    expect(screen.queryByText("put up with")).toBeNull();
    expect(screen.getByRole("link", { name: "4択(英→日)" }).getAttribute("href")).toBe("/idioms/quiz?type=choice");
    expect(screen.getByRole("link", { name: "穴埋め(入力)" }).getAttribute("href")).toBe("/idioms/quiz?type=fill");
    expect(screen.getByRole("link", { name: "文の空所に入れる(4択)" }).getAttribute("href")).toBe("/vocab?topic=idiom");
  });
});
