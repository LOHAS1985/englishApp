// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as api from "../../api/client";
import type { Idiom, IdiomHistoryItem, IdiomProgress } from "../../api/client";
import Idioms from "./Idioms";

const navigate = vi.fn();
vi.mock("react-router-dom", async (importOriginal) => ({
  ...(await importOriginal<typeof import("react-router-dom")>()),
  useNavigate: () => navigate,
}));
vi.mock("../../shared/components/Header", () => ({ default: () => null }));
vi.mock("../../api/client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../api/client")>()),
  loadIdioms: vi.fn(),
  fetchIdiomProgress: vi.fn(),
  fetchIdiomHistory: vi.fn(),
}));

const idiom = (id: string, phrase: string): Idiom => ({
  id,
  phrase,
  meaningJa: "訳",
  example: `I **${phrase}**.`,
  exampleJa: "訳文",
  category: "句動詞",
  level: "TOEIC",
  difficulty: 2,
});
const list = [idiom("i001", "follow up on"), idiom("i002", "put up with"), idiom("i003", "come up with")];

const progress = (over: Partial<IdiomProgress>): IdiomProgress => ({
  idiomId: "i001",
  color: "NONE",
  timesAsked: 1,
  timesCorrect: 1,
  reviewStage: 1,
  nextDueDate: "2999-01-01",
  lastAskedAt: "2026-12-01T00:00:00Z",
  ...over,
});

beforeEach(() => {
  navigate.mockReset();
  vi.mocked(api.loadIdioms).mockReset().mockResolvedValue(list);
  vi.mocked(api.fetchIdiomHistory).mockReset().mockResolvedValue(history);
  vi.mocked(api.fetchIdiomProgress)
    .mockReset()
    .mockResolvedValue([
      progress({ idiomId: "i001", color: "RED", nextDueDate: "2000-01-01", lastAskedAt: "2026-12-02T00:00:00Z" }),
      progress({ idiomId: "i002", color: "BLUE", lastAskedAt: "2026-12-03T00:00:00Z" }),
    ]);
});
const history: IdiomHistoryItem[] = [
  { idiomId: "i002", phrase: "put up with", correct: false, createdAt: "2026-12-03T00:00:00" },
  { idiomId: "i001", phrase: "follow up on", correct: true, createdAt: "2026-12-02T00:00:00" },
];

afterEach(cleanup);

const open = () =>
  render(
    <MemoryRouter>
      <Idioms />
    </MemoryRouter>,
  );

describe("イディオムのメニュー(単語帳のメニューと同じ作り)", () => {
  it("登録数と色ごとの個数、今日の復習・まだ出していない個数を出す", async () => {
    open();
    expect(await screen.findByText("登録 3 個")).toBeTruthy();
    const color = (label: string) => screen.getByText(label).parentElement?.textContent;
    expect(color("無色")).toBe("無色1");
    expect(color("青")).toBe("青1");
    expect(color("黄")).toBe("黄0");
    expect(color("赤")).toBe("赤1");
    const tile = (label: string) => screen.getByText(label).previousElementSibling?.textContent;
    expect(tile("今日の復習")).toBe("1");
    expect(tile("未学習")).toBe("1");
  });

  it("4択・穴埋め・一覧へ進め、最近の解答を新しい順に○×つきで出す", async () => {
    open();
    await screen.findByText("登録 3 個");
    const buttons = screen.getAllByRole("button");
    for (const [label, path] of [
      ["4択", "/idioms/choice"],
      ["穴埋め", "/idioms/fill"],
      ["一覧", "/idioms/list"],
    ]) {
      buttons.find((b) => b.textContent?.startsWith(label))?.click();
      expect(navigate).toHaveBeenLastCalledWith(path);
    }
    // 最近の解答は畳んである
    await userEvent.click(screen.getByRole("button", { name: /^最近の解答/ }));
    const rows = screen
      .getAllByRole("listitem")
      .filter((li) => /[○×]/.test(li.textContent ?? ""))
      .map((li) => li.textContent ?? "");
    expect(rows[0]).toContain("×put up with");
    expect(rows[1]).toContain("○follow up on");
  });

  it("記録が取れなければ集計は出さず、練習と一覧へは進める", async () => {
    vi.mocked(api.fetchIdiomProgress).mockRejectedValue(new Error("x"));
    vi.mocked(api.fetchIdiomHistory).mockRejectedValue(new Error("x"));
    open();
    await userEvent.click(screen.getByRole("button", { name: /^最近の解答/ }));
    expect(await screen.findByText("まだ記録がありません。")).toBeTruthy();
    expect(screen.queryByText(/^登録/)).toBeNull();
    expect(screen.getAllByRole("button").some((b) => b.textContent?.startsWith("一覧"))).toBe(true);
  });
});
