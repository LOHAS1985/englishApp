// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { MockHistoryItem } from "../../api/client";

const fetchMockHistory = vi.hoisted(() => vi.fn());
vi.mock("../../api/client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../api/client")>()),
  fetchMockHistory,
}));

import { EIKEN_TARGET_PERCENT } from "../../shared/eikenProgress";
import MockHistorySection from "./MockHistorySection";

const item = (id: number, total: number, over: Partial<MockHistoryItem> = {}): MockHistoryItem => ({
  id,
  listeningCorrect: 60,
  listeningTotal: 100,
  readingCorrect: 55,
  readingTotal: 100,
  listeningScore: Math.round(total / 2),
  readingScore: Math.round(total / 2),
  estimatedTotal: total,
  createdAt: "2026-12-05T10:00:00",
  ...over,
});

beforeEach(() => {
  fetchMockHistory.mockReset();
});
afterEach(cleanup);

describe("模試の推定点の推移(MockHistorySection)", () => {
  it("TOEIC: 新しい順で届いた履歴を、棒は古い順・表は新しい順に出し、目標との差が分かる", async () => {
    fetchMockHistory.mockResolvedValue([item(3, 940), item(2, 800), item(1, 700)]);
    render(<MockHistorySection />);

    expect(await screen.findByText("模試の推定点(参考値)")).toBeTruthy();
    expect(fetchMockHistory).toHaveBeenCalledWith("toeic");
    expect(screen.getByText("目標 930 点")).toBeTruthy();
    // 棒グラフの数値は古い順(700 → 800 → 940)
    const bars = screen.getAllByTitle(/ 点$/).map((e) => e.getAttribute("title"));
    expect(bars).toEqual(["700 点", "800 点", "940 点"]);
    // 表は新しい順(940 が先頭の行)。目標以上の棒だけ緑
    const rows = within(screen.getByRole("table")).getAllByRole("row");
    expect(rows[1].textContent).toContain("940");
    expect(rows[3].textContent).toContain("700");
    expect(screen.getByTitle("940 点").innerHTML).toContain("bg-[#8fae4e]");
    expect(screen.getByTitle("800 点").innerHTML).toContain("bg-[#2463a8]");
  });

  it("直近10回だけを出す", async () => {
    fetchMockHistory.mockResolvedValue(Array.from({ length: 12 }, (_, i) => item(12 - i, 600 + i)));
    render(<MockHistorySection />);
    await screen.findByText("模試の推定点(参考値)");
    expect(screen.getAllByTitle(/ 点$/)).toHaveLength(10);
  });

  it("まだ受けていないときは、そのことを出す", async () => {
    fetchMockHistory.mockResolvedValue([]);
    render(<MockHistorySection />);
    expect(await screen.findByText("まだ模試を受けていません。")).toBeTruthy();
    expect(screen.queryByRole("table")).toBeNull();
  });

  it("取得に失敗したら、理由を出す", async () => {
    fetchMockHistory.mockRejectedValue(new Error("模試の履歴の取得に失敗しました"));
    render(<MockHistorySection />);
    expect(await screen.findByText("模試の履歴の取得に失敗しました")).toBeTruthy();
  });

  it("英検: 筆記・リスニングの正答率とライティングの得点を並べる(採点なしは「—」)", async () => {
    fetchMockHistory.mockResolvedValue([
      item(2, 70, { exam: "eiken", readingScore: 70, listeningScore: 65, writingScore: 20, writingMax: 32 }),
      item(1, 60, { exam: "eiken", writingScore: null, writingMax: null }),
    ]);
    render(<MockHistorySection kind="eiken" />);

    expect(await screen.findByText("英検 模試の結果")).toBeTruthy();
    expect(fetchMockHistory).toHaveBeenCalledWith("eiken");
    expect(screen.getByText("20 / 32")).toBeTruthy();
    expect(screen.getByText("—")).toBeTruthy();
    expect(screen.getByText(`正答率の合格の目安は ${EIKEN_TARGET_PERCENT}%(参考値)`)).toBeTruthy();
  });

  it("英検: まだ受けていないときは、そのことを出す", async () => {
    fetchMockHistory.mockResolvedValue([]);
    render(<MockHistorySection kind="eiken" />);
    expect(await screen.findByText("まだ模試を受けていません。")).toBeTruthy();
  });
});
