// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as api from "../api/client";
import type { SpeakingHistoryItem } from "../api/client";
import SpeakingHistorySection from "./SpeakingHistorySection";

vi.mock("../api/client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../api/client")>()),
  fetchSpeakingHistory: vi.fn(),
}));

const crit = (score: number, feedback: string) => ({ score, feedback });
const item = (id: number, part: number, total: number): SpeakingHistoryItem => ({
  id,
  setId: "s0001",
  title: "A Day at the Park",
  part,
  transcript: `One sunny morning, a family went to the park. (${id})`,
  speakingSeconds: 60,
  createdAt: "2026-12-06T10:00:00+09:00",
  result: {
    content: crit(3, "内容はおおむね良いです。"),
    structure: crit(3, "構成は自然です。"),
    vocabulary: crit(3, "語彙は適切です。"),
    grammar: crit(3, "文法は正確です。"),
    betterAnswer: "A family enjoyed a sunny morning at the park.",
    total,
  },
});

beforeEach(() => {
  vi.mocked(api.fetchSpeakingHistory).mockReset();
});
afterEach(cleanup);

describe("スピーキング採点履歴", () => {
  it("新しい順に届いた採点を、題・パート・点数で並べる(16点満点)", async () => {
    vi.mocked(api.fetchSpeakingHistory).mockResolvedValue([item(2, 2, 14), item(1, 1, 10)]);
    render(<SpeakingHistorySection />);
    expect(await screen.findByText("スピーキング採点履歴")).toBeTruthy();
    expect(screen.getByText("A Day at the Park / No.2 Q&A")).toBeTruthy();
    expect(screen.getByText("A Day at the Park / No.1 ナレーション")).toBeTruthy();
    expect(screen.getByText("14 / 16")).toBeTruthy();
    expect(screen.getByText("10 / 16")).toBeTruthy();
    expect(screen.getByText("直近 2 件(左が古い)")).toBeTruthy();
    // 推移の棒は古い順(左から右)
    const bars = screen.getByRole("img", { name: "直近の採点の点数の推移" });
    expect(bars.textContent).toBe("1014");
  });

  it("押すと、文字起こし・観点別の点数と講評・直した例を開き、もう一度押すと閉じる", async () => {
    vi.mocked(api.fetchSpeakingHistory).mockResolvedValue([item(1, 1, 12)]);
    render(<SpeakingHistorySection />);
    const user = userEvent.setup();
    const toggle = await screen.findByRole("button", { name: /A Day at the Park/ });
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByText("文字起こし")).toBeNull();

    await user.click(toggle);
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByText("文字起こし")).toBeTruthy();
    expect(screen.getByText(/One sunny morning/)).toBeTruthy();
    expect(screen.getAllByText("3 / 4")).toHaveLength(4);
    expect(screen.getByText("内容はおおむね良いです。")).toBeTruthy();
    expect(screen.getByText("A family enjoyed a sunny morning at the park.")).toBeTruthy();

    await user.click(toggle);
    expect(screen.queryByText("文字起こし")).toBeNull();
  });

  it("まだ採点が無いときは、その旨を出す", async () => {
    vi.mocked(api.fetchSpeakingHistory).mockResolvedValue([]);
    render(<SpeakingHistorySection />);
    expect(await screen.findByText("まだ採点していません。")).toBeTruthy();
  });

  it("取得に失敗したら、その文言を出す", async () => {
    vi.mocked(api.fetchSpeakingHistory).mockImplementation(() => Promise.reject(new Error("採点履歴の取得に失敗しました")));
    render(<SpeakingHistorySection />);
    expect(await screen.findByText("採点履歴の取得に失敗しました")).toBeTruthy();
  });
});
