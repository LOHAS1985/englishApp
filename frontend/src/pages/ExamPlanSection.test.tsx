// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fetchMockHistory, type MockHistoryItem } from "../api/client";
import ExamPlanSection from "./ExamPlanSection";

vi.mock("../api/client", () => ({ fetchMockHistory: vi.fn() }));

const mock = (createdAt: string): MockHistoryItem => ({
  id: 1,
  listeningCorrect: 0,
  listeningTotal: 0,
  readingCorrect: 0,
  readingTotal: 0,
  listeningScore: 0,
  readingScore: 0,
  estimatedTotal: 0,
  createdAt,
});

function renderSection() {
  return render(
    <MemoryRouter>
      <ExamPlanSection />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-05T03:00:00Z")); // 日本時間 12/5 12:00
  vi.mocked(fetchMockHistory).mockReset().mockResolvedValue([]);
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  localStorage.clear();
});

/** 冬の試験(TOEIC・英検の一次が 1/24)の日程で計画を出す。既定の試験日は利用者の受験予定で変わるため、固定する */
const seedWinterDates = () =>
  localStorage.setItem(
    "englishApp.examDates",
    JSON.stringify({ toeic: "2027-01-24", eikenFirst: "2027-01-24", eikenSecond: "2027-02-28" }),
  );

describe("試験までの計画", () => {
  it("試験までの日数・今の時期・次の予定(申込締切)を出す", () => {
    seedWinterDates();
    renderSection();
    expect(screen.getAllByText("あと50日")).toHaveLength(2);
    expect(screen.getByText("あと85日")).toBeTruthy();
    expect(screen.getByText("今の時期: 弱点の強化")).toBeTruthy();
    expect(screen.getByText("TOEIC の申込締切")).toBeTruthy();
    expect(screen.getByText("12/9(水)")).toBeTruthy();
  });

  it("模試の予定は「解く」で模試へ、解いた回は済みにする", async () => {
    seedWinterDates();
    vi.setSystemTime(new Date("2027-01-03T03:00:00Z"));
    vi.mocked(fetchMockHistory).mockImplementation(async (exam) => (exam === "eiken" ? [mock("2027-01-02T10:00:00")] : []));
    renderSection();

    await waitFor(() => expect(screen.getByText("済 ✓")).toBeTruthy());
    expect(screen.getByText("英検 の模試 1回目").className).toContain("line-through");
    expect(screen.getAllByRole("button", { name: "解く →" }).length).toBeGreaterThan(0);
  });

  it("試験日を変えると保存し、公式の日程に戻せる", async () => {
    renderSection();
    await userEvent.click(screen.getByRole("button", { name: "試験日を変える" }));
    fireEvent.change(screen.getByLabelText("TOEIC L&R"), { target: { value: "2027-02-14" } });

    expect(JSON.parse(localStorage.getItem("englishApp.examDates") ?? "{}").toeic).toBe("2027-02-14");
    expect(screen.getAllByText("あと71日").length).toBeGreaterThan(0);

    await userEvent.click(screen.getByRole("button", { name: "公式の日程に戻す" }));
    expect(localStorage.getItem("englishApp.examDates")).toBeNull();
    // 既定は利用者の受験予定(TOEIC 1/31・英検 一次 5/30)
    expect(screen.getAllByText("あと57日").length).toBeGreaterThan(0);
    expect(screen.getByText("あと176日")).toBeTruthy();
  });
});
