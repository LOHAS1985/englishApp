// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as api from "../../api/client";
import type { Idiom, IdiomProgress } from "../../api/client";
import IdiomList from "./IdiomList";

vi.mock("../../shared/components/Header", () => ({ default: () => null }));
vi.mock("../../api/client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../api/client")>()),
  loadIdioms: vi.fn(),
  fetchIdiomProgress: vi.fn(),
  setIdiomColor: vi.fn(),
  setIdiomImportant: vi.fn(),
}));

const list: Idiom[] = [
  { id: "i001", phrase: "follow up on", meaningJa: "〜のフォローをする", example: "I will **follow up on** the order.", exampleJa: "注文の件を追って確認します。", category: "ビジネス", level: "TOEIC", difficulty: 2 },
  { id: "i002", phrase: "put up with", meaningJa: "〜を我慢する", example: "I can't put up with the noise.", exampleJa: "その騒音には我慢できない。", category: "句動詞", level: "英検準1級", difficulty: 3 },
];

const progress = (over: Partial<IdiomProgress>): IdiomProgress => ({
  idiomId: "i002",
  color: "RED",
  timesAsked: 2,
  timesCorrect: 1,
  reviewStage: 0,
  nextDueDate: "2000-01-01",
  lastAskedAt: "2026-12-01T00:00:00Z",
  ...over,
});

beforeEach(() => {
  vi.mocked(api.loadIdioms).mockReset().mockResolvedValue(list);
  vi.mocked(api.fetchIdiomProgress).mockReset().mockResolvedValue([progress({})]);
  vi.mocked(api.setIdiomColor).mockReset().mockResolvedValue(progress({ color: "BLUE" }));
});
afterEach(cleanup);

const open = () =>
  render(
    <MemoryRouter>
      <IdiomList />
    </MemoryRouter>,
  );

describe("イディオムの一覧(単語帳の一覧と同じ作り)", () => {
  it("語句・訳・例文と出題の状況を出し、まだ出していないものはそう表示する", async () => {
    open();
    expect(await screen.findByText("follow up on", { selector: "p" })).toBeTruthy();
    // 例文と出題の状況は、行を開くと出る
    await userEvent.click(screen.getByRole("button", { name: "「follow up on」の詳細" }));
    await userEvent.click(screen.getByRole("button", { name: "「put up with」の詳細" }));
    expect(screen.getByText("follow up on", { selector: "strong" })).toBeTruthy();
    expect(screen.getByText("注文の件を追って確認します。")).toBeTruthy();
    expect(screen.getByText("まだ出していません")).toBeTruthy();
    // 正解の割合を帯で出す。次の復習日は出さない
    expect(screen.getByText("正解率 50%")).toBeTruthy();
    expect(screen.getByText("1 / 2回")).toBeTruthy();
    expect(screen.queryByText(/次の復習/)).toBeNull();
    // 種類・試験と、水準(単語帳と同じ点数の目安)
    expect(screen.getByText("ビジネス・TOEIC")).toBeTruthy();
    expect(screen.getByText("730点", { selector: "span" })).toBeTruthy();
  });

  it("色・今日の復習・未学習のボタンに件数が付き、押すと絞り込める", async () => {
    open();
    await screen.findByText("follow up on", { selector: "p" });
    const user = userEvent.setup();
    expect(screen.getByRole("button", { name: "すべて 2" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "今日の復習 1" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "未学習 1" })).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "赤(苦手) 1" }));
    expect(screen.queryByText("follow up on", { selector: "p" })).toBeNull();
    expect(screen.getByText("put up with", { selector: "p" })).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "未学習 1" }));
    expect(screen.getByText("follow up on", { selector: "p" })).toBeTruthy();
    expect(screen.queryByText("put up with", { selector: "p" })).toBeNull();
  });

  it("検索・試験・レベルで絞り込め、並べ替えられる", async () => {
    open();
    await screen.findByText("follow up on", { selector: "p" });
    const user = userEvent.setup();
    await user.type(screen.getByRole("searchbox", { name: "検索" }), "我慢");
    expect(screen.queryByText("follow up on", { selector: "p" })).toBeNull();
    expect(screen.getByText("put up with", { selector: "p" })).toBeTruthy();
    await user.clear(screen.getByRole("searchbox"));

    await user.selectOptions(screen.getByRole("combobox", { name: "試験・場面" }), "TOEIC");
    expect(screen.queryByText("put up with", { selector: "p" })).toBeNull();
    await user.selectOptions(screen.getByRole("combobox", { name: "試験・場面" }), "all");

    await user.selectOptions(screen.getByRole("combobox", { name: "レベル" }), "860点");
    expect(screen.queryByText("follow up on", { selector: "p" })).toBeNull();
    expect(screen.getByText("put up with", { selector: "p" })).toBeTruthy();
    await user.selectOptions(screen.getByRole("combobox", { name: "レベル" }), "all");

    await user.selectOptions(screen.getByRole("combobox", { name: "並べ替え" }), "色順(赤→黄→無色→青)");
    const names = screen.getAllByRole("listitem").map((li) => within(li).getByText(/follow up on|put up with/, { selector: "p" }).textContent);
    expect(names[0]).toContain("put up with");
  });

  it("色を付け替えると保存し、保存できなければ元の色に戻す", async () => {
    open();
    await screen.findByText("follow up on", { selector: "p" });
    const user = userEvent.setup();
    const first = screen.getAllByRole("listitem")[0];
    await user.click(within(first).getByRole("button", { name: "青(覚えた)" }));
    expect(vi.mocked(api.setIdiomColor)).toHaveBeenCalledWith("i001", "BLUE");
    expect(within(first).getByRole("button", { name: "青(覚えた)" }).getAttribute("aria-pressed")).toBe("true");

    vi.mocked(api.setIdiomColor).mockRejectedValueOnce(new Error("失敗"));
    await user.click(within(first).getByRole("button", { name: "黄(あいまい)" }));
    expect(await screen.findByText(/色の変更に失敗しました|失敗/)).toBeTruthy();
    expect(within(first).getByRole("button", { name: "青(覚えた)" }).getAttribute("aria-pressed")).toBe("true");
  });
});

describe("イディオムの一覧: 重要語句", () => {
  it("語句の左の星で指定して、「重要語句」で絞り込める", async () => {
    vi.mocked(api.setIdiomImportant).mockReset().mockResolvedValue(progress({ important: true }));
    open();
    await screen.findByText("put up with");

    const star = screen.getAllByRole("button", { name: "重要語句" })[1]!;
    await userEvent.click(star);
    expect(api.setIdiomImportant).toHaveBeenCalledWith("i002", true);

    await userEvent.click(screen.getByRole("button", { name: "★ 重要語句 1" }));
    expect(screen.getByText("put up with")).toBeTruthy();
    expect(screen.queryByText("follow up on")).toBeNull();
  });
});
