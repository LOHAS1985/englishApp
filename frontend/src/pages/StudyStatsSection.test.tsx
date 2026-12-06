// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as api from "../api/client";
import type { StatsSummary, StudyLogItem } from "../api/client";
import StudyStatsSection from "./StudyStatsSection";

vi.mock("../api/client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../api/client")>()),
  fetchStatsSummary: vi.fn(),
  fetchStudyHistory: vi.fn(),
}));

const totals = (sessions = 0, seconds = 0, correct = 0, total = 0) => ({ sessions, seconds, correct, total });
const zero = { listening: 0, reading: 0, writing: 0, speaking: 0, vocab: 0, story: 0 };

const summary: StatsSummary = {
  today: totals(3, 1800),
  skills: [
    { skill: "listening", week: totals(5, 2700), month: totals(8, 5400, 36, 45) },
    { skill: "speaking", week: totals(), month: totals() },
  ],
  types: [
    { type: "toeic-part2", month: totals(2, 600, 4, 10) },
    { type: "toeic-part3", month: totals(2, 600, 9, 10) },
    { type: "toeic-part5", month: totals(2, 600, 6, 10) },
    { type: "toeic-part7", month: totals(1, 300, 2, 4) }, // 5問未満は弱点に入れない
  ],
  daily: [
    { date: "2026-12-05", seconds: { ...zero, listening: 900 } },
    { date: "2026-12-06", seconds: { ...zero, listening: 600, reading: 300 } },
  ],
  review: { vocab: { feature: "vocab", due: 5, pending: 0 }, grammar: { feature: "grammar", due: 3, pending: 0 } },
};

const open = (part: "overview" | "weak" | "history") =>
  render(
    <MemoryRouter>
      <StudyStatsSection part={part} />
    </MemoryRouter>,
  );

beforeEach(() => {
  vi.mocked(api.fetchStatsSummary).mockReset().mockResolvedValue(summary);
  vi.mocked(api.fetchStudyHistory).mockReset().mockResolvedValue([]);
});
afterEach(cleanup);

describe("学習時間の欄(概要)", () => {
  it("今日の学習時間・解いた数・復習の数を出し、復習から語彙・文法へ飛べる", async () => {
    open("overview");
    expect(await screen.findByText("今日の学習")).toBeTruthy();
    expect(screen.getByText("今日解いた数").nextElementSibling?.textContent).toBe("3");
    expect(screen.getByText("今日の復習").nextElementSibling?.textContent).toBe("8 問");
    expect(screen.getByRole("link", { name: "語彙 5" }).getAttribute("href")).toBe("/vocab?review=1");
    expect(screen.getByRole("link", { name: "文法 3" }).getAttribute("href")).toBe("/grammar?review=1");
  });

  it("技能別の表に、7日の時間・回数と30日の時間・正答率を出す。解いていない技能の正答率は「—」", async () => {
    open("overview");
    const table = await screen.findByRole("table");
    const listening = within(table).getByRole("row", { name: /リスニング/ });
    expect(listening.textContent).toContain("45分");
    expect(listening.textContent).toContain("90分");
    expect(listening.textContent).toContain("80%");
    expect(within(table).getByRole("row", { name: /スピーキング/ }).textContent).toContain("—");
  });

  it("取得に失敗したら、その文言を出す", async () => {
    vi.mocked(api.fetchStatsSummary).mockRejectedValue(new Error("学習記録を取得できませんでした"));
    open("overview");
    expect(await screen.findByText("学習記録を取得できませんでした")).toBeTruthy();
  });
});

describe("学習時間の欄(弱点)", () => {
  it("5問以上解いた形式を、正答率が低い順に出す。5問未満は出さない", async () => {
    open("weak");
    expect(await screen.findByText("正答率が低い形式(30日)")).toBeTruthy();
    const rows = screen.getAllByText(/^TOEIC Part/).map((e) => e.textContent);
    expect(rows).toEqual(["TOEIC Part 2", "TOEIC Part 5", "TOEIC Part 3"]);
    expect(screen.getByText("40%")).toBeTruthy();
    expect(screen.queryByText(/Part 7/)).toBeNull();
  });

  it("対象が無いときは、表示される条件を出す", async () => {
    vi.mocked(api.fetchStatsSummary).mockResolvedValue({ ...summary, types: [] });
    open("weak");
    expect(await screen.findByText("5問以上で表示されます")).toBeTruthy();
  });
});

describe("学習時間の欄(最近の学習)", () => {
  const log = (id: number, type: string, correct: number | null, total: number | null, durationSeconds: number): StudyLogItem => ({
    id, feature: "vocab", type, itemId: null, correct, total, durationSeconds, createdAt: "2026-12-06T10:30:00+09:00",
  });

  it("形式名・正誤・時間(1分未満は1分)を出す", async () => {
    vi.mocked(api.fetchStudyHistory).mockResolvedValue([log(1, "toeic-part3", 2, 3, 400), log(2, "eiken-opinion", null, null, 20)]);
    open("history");
    expect(await screen.findByText("最近の学習")).toBeTruthy();
    expect(screen.getByText("2/3・7分")).toBeTruthy();
    expect(screen.getByText("1分")).toBeTruthy();
  });

  it("記録が無いときは、無いと出す", async () => {
    open("history");
    expect(await screen.findByText("まだ記録がありません。")).toBeTruthy();
  });
});
