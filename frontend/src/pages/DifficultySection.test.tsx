// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchDifficultyStats, type DifficultyStat } from "../api/client";
import DifficultySection from "./DifficultySection";

vi.mock("../api/client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../api/client")>()),
  fetchDifficultyStats: vi.fn(),
}));

afterEach(cleanup);

/** [設問数, 解いた数, 正解数] をレベル1〜5の順に並べる */
const row = (feature: DifficultyStat["feature"], type: string, counts: number[][]): DifficultyStat => ({
  feature,
  type,
  levels: counts.map(([available, answered, correct], i) => ({ level: i + 1, available, answered, correct })),
});

const empty = [0, 0, 0];

describe("MyPage の難易度別の正答率", () => {
  it("技能ごとにレベル別の正答率を足して出し、解いていないマスと問題のないマスを分ける", async () => {
    vi.mocked(fetchDifficultyStats).mockResolvedValue({
      items: [
        row("listening", "toeic-part2", [[10, 10, 9], [10, 0, 0], empty, empty, empty]),
        row("listening", "toeic-part3", [[10, 10, 5], empty, empty, empty, empty]),
      ],
      uncounted: 0,
    });

    render(<DifficultySection />);

    const listening = (await screen.findByText("リスニング")).closest("tr")!;
    expect(within(listening).getByText("70%")).toBeTruthy();
    expect(within(listening).getByText("14/20")).toBeTruthy();
    expect(within(listening).getByText("—")).toBeTruthy();
    expect(within(listening).getAllByText("なし")).toHaveLength(3);
    expect(screen.queryByText("TOEIC Part 2")).toBeNull();
    expect(screen.queryByText(/数えていません/)).toBeNull();
  });

  it("形式ごとの内訳を開ける。数えられない解答があれば数を出す", async () => {
    vi.mocked(fetchDifficultyStats).mockResolvedValue({
      items: [
        row("listening", "toeic-part2", [[10, 10, 9], empty, empty, empty, empty]),
        row("listening", "toeic-part3", [[10, 10, 5], empty, empty, empty, empty]),
      ],
      uncounted: 12,
    });

    render(<DifficultySection />);
    fireEvent.click(await screen.findByRole("button", { name: "形式ごとに見る" }));

    expect(within(screen.getByText("TOEIC Part 2").closest("tr")!).getByText("90%")).toBeTruthy();
    expect(within(screen.getByText("TOEIC Part 3").closest("tr")!).getByText("50%")).toBeTruthy();
    expect(screen.getByText(/解答 12問は、数えていません/)).toBeTruthy();
  });
});
