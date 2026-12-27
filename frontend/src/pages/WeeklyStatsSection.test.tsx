// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fetchStatsSummary, fetchStudyDay, type Skill, type StatsSummary, type StudyTotals } from "../api/client";
import { buildWeeklyReport, jstDate, saveWeeklyReport } from "../shared/weeklyReport";
import WeeklyStatsSection from "./WeeklyStatsSection";

vi.mock("../api/client", () => ({ fetchStatsSummary: vi.fn(), fetchStudyDay: vi.fn() }));

const SKILLS: Skill[] = ["listening", "reading", "writing", "speaking", "vocab"];
const totals = (sessions = 0, seconds = 0, correct = 0, total = 0): StudyTotals => ({ sessions, seconds, correct, total });

/** 今日(日本時間)を最後にした7日分の集計。listening は1500秒・30問、writing は2題 */
function summary(active = true): StatsSummary {
  const today = jstDate();
  const seconds = (s: Partial<Record<Skill, number>>) =>
    Object.fromEntries(SKILLS.map((k) => [k, s[k] ?? 0])) as Record<Skill, number>;
  return {
    today: totals(),
    skills: SKILLS.map((skill) => ({
      skill,
      week: !active
        ? totals()
        : skill === "listening"
          ? totals(3, 1500, 20, 30)
          : skill === "writing"
            ? totals(2, 1800, 24, 32)
            : totals(),
      month: totals(),
    })),
    types: active
      ? [
          { type: "toeic-part2", skill: "listening", week: totals(3, 1500, 20, 30), month: totals(3, 1500, 20, 30) },
          { type: "eiken-opinion", skill: "writing", week: totals(2, 1800, 24, 32), month: totals() },
        ]
      : [],
    daily: [{ date: today, seconds: seconds(active ? { listening: 1500, writing: 1800 } : {}) }],
    review: {},
  };
}

const show = () =>
  render(
    <MemoryRouter>
      <WeeklyStatsSection />
    </MemoryRouter>,
  );

beforeEach(() => {
  localStorage.clear();
  vi.mocked(fetchStatsSummary).mockReset();
  vi.mocked(fetchStudyDay).mockReset();
});
afterEach(cleanup);

describe("今週の学習", () => {
  it("技能別の時間・問題数と、形式別の表を出す", async () => {
    vi.mocked(fetchStatsSummary).mockResolvedValue(summary());

    show();

    await waitFor(() => expect(screen.getByText("今週の学習")).toBeTruthy());
    // 技能別の表: リスニングは 25分・30問・正答率 67%、ライティングは 30分・2題(正答率は出さない)
    const skills = screen.getByRole("table", { name: "技能別" });
    const listening = within(skills).getByText("リスニング").closest("tr")!;
    expect(within(listening).getByText("25分")).toBeTruthy();
    expect(within(listening).getByText("30問")).toBeTruthy();
    expect(within(listening).getByText("67%")).toBeTruthy();
    const writing = within(skills).getByText("ライティング").closest("tr")!;
    expect(within(writing).getByText("30分")).toBeTruthy();
    expect(within(writing).getByText("2題")).toBeTruthy();
    expect(within(writing).getAllByText("-")).toHaveLength(1);
    // 学習していない技能(リーディング)は、時間・問題数・正答率がすべて「-」
    const reading = within(skills).getByText("リーディング").closest("tr")!;
    expect(within(reading).getAllByText("-")).toHaveLength(3);
    // 合計
    expect(screen.getByText("55分")).toBeTruthy();
    // 形式別の表
    const table = screen.getByRole("table", { name: "形式別" });
    const part2 = within(table).getByText("TOEIC Part 2").closest("tr")!;
    expect(within(part2).getByText("25分")).toBeTruthy();
    expect(within(part2).getByText("30問")).toBeTruthy();
    expect(within(part2).getByText("67%")).toBeTruthy();
    const opinion = within(table).getByText("英検 意見論述").closest("tr")!;
    expect(within(opinion).getByText("2題")).toBeTruthy();
    expect(within(opinion).getByText("-")).toBeTruthy();
  });

  it("日を押すと、その日の記録(時刻・形式・正答・時間)を新しい順に出し、もう一度押すと閉じる", async () => {
    vi.mocked(fetchStatsSummary).mockResolvedValue(summary());
    const today = jstDate();
    vi.mocked(fetchStudyDay).mockResolvedValue([
      { id: 2, feature: "writing", type: "eiken-opinion", itemId: "w1", correct: null, total: null, durationSeconds: 1800, createdAt: `${today}T21:05:33` },
      { id: 1, feature: "listening", type: "toeic-part2", itemId: "l1", correct: 4, total: 5, durationSeconds: 120, createdAt: `${today}T07:30:00` },
    ]);

    show();

    const button = await waitFor(() => screen.getByRole("button", { pressed: false, name: /の記録$/ }));
    fireEvent.click(button);

    const panel = await waitFor(() => screen.getByLabelText(/の記録一覧$/));
    expect(fetchStudyDay).toHaveBeenCalledWith(today);
    await waitFor(() => expect(within(panel).getByText("TOEIC Part 2")).toBeTruthy());
    expect(within(panel).getByText("21:05")).toBeTruthy();
    expect(within(panel).getByText("英検 意見論述")).toBeTruthy();
    expect(within(panel).getByText("4/5・2分")).toBeTruthy();
    expect(within(panel).getByText("2件・合計 32分")).toBeTruthy();
    // 新しい順(21:05 が 07:30 より上)
    const rows = within(panel).getAllByRole("listitem");
    expect(rows[0]?.textContent).toContain("21:05");
    expect(rows[1]?.textContent).toContain("07:30");

    fireEvent.click(screen.getByRole("button", { pressed: true, name: /の記録$/ }));
    expect(screen.queryByLabelText(/の記録一覧$/)).toBeNull();
  });

  it("日を選んで記録がないときと、取得に失敗したときは、その旨を出す", async () => {
    vi.mocked(fetchStatsSummary).mockResolvedValue(summary());
    vi.mocked(fetchStudyDay).mockResolvedValueOnce([]).mockRejectedValueOnce(new Error("x"));

    show();

    const button = await waitFor(() => screen.getByRole("button", { name: /の記録$/ }));
    fireEvent.click(button);
    await waitFor(() => expect(screen.getByText("この日は、記録がありません。")).toBeTruthy());
    // 閉じて開き直すと、取り直す(今度は失敗)
    fireEvent.click(button);
    fireEvent.click(button);
    await waitFor(() => expect(screen.getByText("この日の記録を取得できませんでした。")).toBeTruthy());
  });

  it("弱点として、5問以上解いて正答率が80%未満の形式を、練習へのリンク付きで出す", async () => {
    vi.mocked(fetchStatsSummary).mockResolvedValue(summary());

    show();

    await waitFor(() => expect(screen.getByLabelText("弱点")).toBeTruthy());
    const weak = screen.getByLabelText("弱点");
    // Part 2(20/30=67%)は弱点。英検の意見論述は正誤がないので挙げない
    expect(within(weak).getByText("TOEIC Part 2")).toBeTruthy();
    expect(within(weak).getByText("67%")).toBeTruthy();
    expect(within(weak).queryByText("英検 意見論述")).toBeNull();
    expect(within(weak).getByRole("link", { name: "練習する" }).getAttribute("href")).toBe("/listening?type=toeic-part2");
    // 弱点とする基準(期間ごとの問数と正答率)を、そのまま出す
    expect(within(weak).getByText("基準: 5問以上解いて正答率が80%未満(最大3件)")).toBeTruthy();
  });

  it("弱点の形式に、練習のあとの変化(それ以前→直近7日)を出す。問数が足りなければ出さない", async () => {
    const s = summary();
    // Part 2: 直近7日 20/30(67%)、それ以前 (25-20)/(55-30)=5/25(20%)ではなく、それ以前 14/25=56% になるよう月を決める
    s.types = [
      { type: "toeic-part2", skill: "listening", week: totals(3, 1500, 20, 30), month: totals(6, 3000, 34, 55) },
      { type: "toeic-part3", skill: "listening", week: totals(1, 400, 2, 3), month: totals(2, 800, 8, 20) },
    ];
    vi.mocked(fetchStatsSummary).mockResolvedValue(s);

    show();

    const weak = await waitFor(() => screen.getByLabelText("弱点"));
    const part2 = within(weak).getByText("TOEIC Part 2").closest("li")!;
    // それ以前 14/25=56% → 直近7日 67%(+11pt)
    expect(part2.textContent).toContain("それ以前 56% → 直近7日 67%");
    expect(within(part2).getByText("+11pt")).toBeTruthy();
    fireEvent.click(within(weak).getByRole("button", { name: "直近30日" }));
    // Part 3 は直近7日が3問なので、変化は出さない
    const part3 = within(weak).getByText("TOEIC Part 3").closest("li")!;
    expect(part3.textContent).not.toContain("それ以前");
  });

  it("弱点が無いときは、その旨を出す", async () => {
    const s = summary();
    s.types = [{ type: "toeic-part2", skill: "listening", week: totals(3, 1500, 28, 30), month: totals(3, 1500, 28, 30) }];
    vi.mocked(fetchStatsSummary).mockResolvedValue(s);

    show();

    await waitFor(() => expect(screen.getByText(/下回った形式は、今週はありません/)).toBeTruthy());
  });

  it("期間を「直近30日」に切り替えると、今週は少なかった形式も弱点に出る", async () => {
    const s = summary();
    // Part 3 は今週3問(2/3)だが、直近30日では 5/12。Part 2 は今週は 20/30(67%)
    s.types = [
      { type: "toeic-part2", skill: "listening", week: totals(3, 1500, 20, 30), month: totals(3, 1500, 20, 30) },
      { type: "toeic-part3", skill: "listening", week: totals(1, 400, 2, 3), month: totals(3, 1200, 5, 12) },
    ];
    vi.mocked(fetchStatsSummary).mockResolvedValue(s);

    show();

    const weak = await waitFor(() => screen.getByLabelText("弱点"));
    expect(within(weak).queryByText("TOEIC Part 3")).toBeNull();
    expect(within(weak).getByRole("button", { name: "今週" }).getAttribute("aria-pressed")).toBe("true");

    fireEvent.click(within(weak).getByRole("button", { name: "直近30日" }));

    expect(within(weak).getByRole("button", { name: "直近30日" }).getAttribute("aria-pressed")).toBe("true");
    expect(within(weak).getByText("TOEIC Part 3")).toBeTruthy();
    expect(within(weak).getByText("42%")).toBeTruthy();
    expect(within(weak).getByText("(12問)")).toBeTruthy();
    expect(within(weak).getByText("基準: 10問以上解いて正答率が80%未満(最大3件)")).toBeTruthy();
  });

  it("学習の記録が無い週は、そのことを伝える", async () => {
    vi.mocked(fetchStatsSummary).mockResolvedValue(summary(false));

    show();

    await waitFor(() => expect(screen.getByText(/まだ学習の記録がありません/)).toBeTruthy());
    expect(screen.queryByRole("table")).toBeNull();
  });

  it("保存した内容は、応答を待たずにすぐ出し、取得に失敗しても残して知らせる", async () => {
    saveWeeklyReport(buildWeeklyReport(summary()));
    vi.mocked(fetchStatsSummary).mockRejectedValue(new Error("サーバーに接続できません"));

    show();

    // 描画の直後から見える(リスニングの正答率 67%)
    const skillRow = () => within(screen.getByRole("table", { name: "技能別" })).getByText("リスニング").closest("tr")!;
    expect(within(skillRow()).getByText("67%")).toBeTruthy();
    await waitFor(() => expect(screen.getByText(/最新の状況を取得できませんでした/)).toBeTruthy());
    expect(within(skillRow()).getByText("67%")).toBeTruthy();
  });

  it("保存が無いまま取得に失敗したら、短く知らせる", async () => {
    vi.mocked(fetchStatsSummary).mockRejectedValue(new Error("サーバーに接続できません"));

    show();

    expect(screen.getByText("今週の学習を読み込んでいます…")).toBeTruthy();
    await waitFor(() => expect(screen.getByText("今週の学習を取得できませんでした。")).toBeTruthy());
  });
});
