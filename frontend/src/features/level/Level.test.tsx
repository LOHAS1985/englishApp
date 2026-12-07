// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { LevelSummary } from "../../api/client";

const fetchLevel = vi.hoisted(() => vi.fn());
vi.mock("../../api/client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../api/client")>()),
  fetchLevel,
}));

import LevelBadge from "./LevelBadge";
import LevelSection from "./LevelSection";

const level = (over: Partial<LevelSummary> = {}): LevelSummary =>
  ({
    level: 12,
    maxLevel: 100,
    totalXp: 1500,
    levelStartXp: 1000,
    nextLevelXp: 2000,
    today: { total: 120, answers: 60, time: 40, bonus: 20, multiplier: 1, minutes: 30, skills: 4 },
    streakDays: 5,
    dailyTargetXp: 100,
    expectedXp: 1400,
    expectedLevel: 11,
    recentDays: [
      { date: "2026-12-06", xp: 50 },
      { date: "2026-12-07", xp: 100 },
    ],
    ...over,
  }) as LevelSummary;

beforeEach(() => {
  fetchLevel.mockReset();
});
afterEach(cleanup);

const badge = () =>
  render(
    <MemoryRouter>
      <LevelBadge />
    </MemoryRouter>,
  );

describe("ヘッダーのレベル(LevelBadge)", () => {
  it("取得の間は「Lv.…」の入口を出し、取れたらレベルと今のレベルでの経験値(分子/分母)・メータを出す", async () => {
    fetchLevel.mockResolvedValue(level());
    badge();
    expect(screen.getByRole("link").textContent).toBe("Lv.…");

    expect(await screen.findByText("Lv.12")).toBeTruthy();
    expect(screen.getByText("500 / 1,000 XP")).toBeTruthy();
    expect(screen.getByRole("progressbar", { name: "次のレベルまでの経験値" }).getAttribute("aria-valuenow")).toBe("50");
    expect(screen.getByRole("link").getAttribute("href")).toBe("/mypage");
    expect(screen.getByRole("link").getAttribute("title")).toBe("累計 1,500 XP");
  });

  it("最高レベルでは「MAX」を出す", async () => {
    fetchLevel.mockResolvedValue(level({ level: 100, nextLevelXp: null }));
    badge();
    expect(await screen.findByText("MAX")).toBeTruthy();
    expect(screen.getByRole("progressbar").getAttribute("aria-valuenow")).toBe("100");
  });

  it("取得に失敗しても、マイページへの入口は残す", async () => {
    fetchLevel.mockRejectedValue(new Error("サーバーに接続できません"));
    badge();
    await waitFor(() => expect(fetchLevel).toHaveBeenCalled());
    expect(screen.getByRole("link", { name: "Lv.…" }).getAttribute("href")).toBe("/mypage");
  });
});

describe("マイページのレベル欄(LevelSection)", () => {
  it("レベル・累計と次のレベルまで・連続学習・今日の経験値の内訳を出す", async () => {
    fetchLevel.mockResolvedValue(level());
    render(<LevelSection />);

    expect(await screen.findByText("Lv.12")).toBeTruthy();
    expect(screen.getByText(/累計 1,500 XP・次のレベルまで 500 XP/)).toBeTruthy();
    expect(screen.getByText("5 日")).toBeTruthy();
    expect(screen.getByText("120 XP")).toBeTruthy();
    expect(screen.getByText("解答 60 + 時間 40 + ボーナス 20")).toBeTruthy();
  });

  it("連続学習の倍率が1を超えるときだけ、内訳に倍率を足す", async () => {
    fetchLevel.mockResolvedValue(level({ today: { ...level().today, multiplier: 1.1 } }));
    render(<LevelSection />);
    expect(await screen.findByText(/× 連続 1\.10/)).toBeTruthy();
  });

  it("最高レベルでは「次のレベルまで」を出さない", async () => {
    fetchLevel.mockResolvedValue(level({ level: 100, nextLevelXp: null }));
    render(<LevelSection />);
    const total = await screen.findByText(/累計 1,500 XP/);
    expect(total.textContent).not.toContain("次のレベルまで");
  });

  it("取得に失敗したら、理由を出す", async () => {
    fetchLevel.mockRejectedValue(new Error("レベルの取得に失敗しました"));
    render(<LevelSection />);
    expect(await screen.findByText("レベルの取得に失敗しました")).toBeTruthy();
  });
});
