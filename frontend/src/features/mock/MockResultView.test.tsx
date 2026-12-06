// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { MockPartScore, MockResult } from "../../api/client";
import { byWeakest } from "./mockFormat";
import MockResultView from "./MockResultView";

afterEach(cleanup);

const section = (skill: "listening" | "reading", correct: number, total: number) => ({
  skill, correct, total, estimated: 300, target: 475, seconds: 60,
});

const result = (parts: MockPartScore[]): MockResult => ({
  id: 1,
  exam: "toeic",
  listening: section("listening", 2, 5),
  reading: section("reading", 1, 1),
  estimatedTotal: 600,
  targetTotal: 930,
  parts,
});

const open = (r: MockResult) =>
  render(
    <MemoryRouter>
      <MockResultView result={r} onRetry={vi.fn()} />
    </MemoryRouter>,
  );

describe("形式を、正答率が低い順に並べる", () => {
  it("率が同じなら問題数の多い形式を先にし、元の並びは変えない", () => {
    const parts: MockPartScore[] = [
      { type: "toeic-part5", correct: 1, total: 1 },
      { type: "toeic-part2", correct: 2, total: 5 },
      { type: "toeic-part3", correct: 2, total: 5 },
      { type: "toeic-part4", correct: 1, total: 2 },
    ];
    expect(byWeakest(parts).map((p) => p.type)).toEqual(["toeic-part2", "toeic-part3", "toeic-part4", "toeic-part5"]);
    expect(parts[0].type).toBe("toeic-part5");
  });
});

describe("模試の結果(復習へのつながり)", () => {
  it("最も正答率が低い形式に印を付け、間違えた問題の数と一覧へのリンクを出す", () => {
    open(result([{ type: "toeic-part5", correct: 1, total: 1 }, { type: "toeic-part2", correct: 2, total: 5 }]));
    expect(screen.getAllByText("最も低い")).toHaveLength(1);
    expect(screen.getByText("TOEIC Part 2").parentElement?.textContent).toContain("最も低い");
    expect(screen.getByText("3").textContent).toBe("3");
    expect(screen.getByText(/は、復習の対象に入りました/)).toBeTruthy();
    expect(screen.getByRole("link", { name: "間違えた問題を見る" }).getAttribute("href")).toBe("/mistakes");
  });

  it("全問正解なら、復習の案内も印も出さない", () => {
    open(result([{ type: "toeic-part5", correct: 3, total: 3 }]));
    expect(screen.queryByText("最も低い")).toBeNull();
    expect(screen.queryByRole("link", { name: "間違えた問題を見る" })).toBeNull();
  });
});
