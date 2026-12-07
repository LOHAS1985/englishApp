// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import type { Skill, StatsSummary, StudyTotals } from "../api/client";
import {
  buildWeeklyReport,
  formatDuration,
  jstDate,
  loadSavedWeeklyReport,
  saveWeeklyReport,
  trendOf,
  weakTypes,
} from "./weeklyReport";

const SKILLS: Skill[] = ["listening", "reading", "writing", "speaking", "vocab", "story"];
const totals = (sessions = 0, seconds = 0, correct = 0, total = 0): StudyTotals => ({ sessions, seconds, correct, total });

function summary(): StatsSummary {
  const day = (date: string, seconds: Partial<Record<Skill, number>>) => ({
    date,
    seconds: Object.fromEntries(SKILLS.map((s) => [s, seconds[s] ?? 0])) as Record<Skill, number>,
  });
  return {
    today: totals(),
    skills: [
      { skill: "listening", week: totals(3, 1500, 20, 30), month: totals() },
      { skill: "reading", week: totals(2, 900, 6, 10), month: totals() },
      { skill: "writing", week: totals(2, 1800, 24, 32), month: totals() },
      { skill: "speaking", week: totals(), month: totals() },
      { skill: "vocab", week: totals(4, 600, 30, 40), month: totals() },
      { skill: "story", week: totals(2, 1200, 5, 6), month: totals() },
    ],
    types: [
      { type: "eiken-opinion", skill: "writing", week: totals(2, 1800, 24, 32), month: totals() },
      { type: "toeic-part3", skill: "listening", week: totals(1, 400, 2, 3), month: totals(3, 1200, 5, 12) },
      { type: "toeic-part2", skill: "listening", week: totals(2, 1100, 18, 27), month: totals(6, 3000, 36, 60) },
      { type: "wordbook-choice", skill: "vocab", week: totals(4, 600, 30, 40), month: totals(8, 1500, 60, 80) },
      { type: "story", skill: "story", week: totals(2, 1200, 5, 6), month: totals(3, 1500, 9, 10) },
      // 今週は学習していない形式(直近30日にだけある)
      { type: "toeic-part4", skill: "listening", week: totals(), month: totals(1, 300, 2, 3) },
    ],
    daily: [
      day("2026-11-10", { listening: 999 }), // 7日より前(表示しない)
      day("2026-11-11", {}),
      day("2026-11-12", { listening: 600 }),
      day("2026-11-13", {}),
      day("2026-11-14", { reading: 900, vocab: 300 }),
      day("2026-11-15", {}),
      day("2026-11-16", { writing: 1800 }),
      day("2026-11-17", { listening: 900, vocab: 300 }),
    ],
    review: {},
  };
}

describe("buildWeeklyReport", () => {
  it("技能ごとに時間・問題数・正答率を出す(技能の並びは決まっている)", () => {
    const report = buildWeeklyReport(summary());
    expect(report.skills.map((s) => s.skill)).toEqual(["listening", "reading", "speaking", "writing", "vocab", "story"]);
    const listening = report.skills.find((s) => s.skill === "listening")!;
    expect(listening).toMatchObject({ seconds: 1500, count: 30, unit: "問" });
    expect(listening.accuracy).toBeCloseTo(20 / 30);
  });

  it("物語(読書)は読解に入れず、単独の技能として時間と設問数・正答率を出す", () => {
    const report = buildWeeklyReport(summary());
    const story = report.skills.find((s) => s.skill === "story")!;
    expect(story).toMatchObject({ seconds: 1200, count: 6, unit: "問" });
    expect(story.accuracy).toBeCloseTo(5 / 6);
    // 読解の数字には混ざらない
    expect(report.skills.find((s) => s.skill === "reading")).toMatchObject({ seconds: 900, count: 10 });
    expect(report.types.find((x) => x.type === "story")?.skill).toBe("story");
  });

  it("ライティング・スピーキングは、問題数ではなく題数(回数)で数え、正答率は出さない", () => {
    const report = buildWeeklyReport(summary());
    const writing = report.skills.find((s) => s.skill === "writing")!;
    expect(writing).toMatchObject({ count: 2, unit: "題", accuracy: null });
    // 学習していない技能は 0
    expect(report.skills.find((s) => s.skill === "speaking")).toMatchObject({ seconds: 0, count: 0 });
  });

  it("日別は直近7日で、最後の日が今日。技能ごとの秒数と合計を持つ", () => {
    const report = buildWeeklyReport(summary());
    expect(report.days).toHaveLength(7);
    expect(report.days[0]?.date).toBe("2026-11-11");
    expect(report.days.at(-1)).toMatchObject({ date: "2026-11-17", isToday: true, totalSeconds: 1200 });
    expect(report.days.filter((d) => d.isToday)).toHaveLength(1);
    expect(report.days[3]?.totalSeconds).toBe(1200);
    expect(report.days.at(-1)).toMatchObject({ label: "11/17", weekday: "火" });
  });

  it("形式別は、今週学習した形式だけを、技能の順・時間の長い順に並べる", () => {
    const report = buildWeeklyReport(summary());
    expect(report.types.map((t) => t.type)).toEqual([
      "toeic-part2",
      "toeic-part3",
      "eiken-opinion",
      "wordbook-choice",
      "story",
    ]);
    expect(report.types[0]).toMatchObject({ label: "TOEIC Part 2", count: 27, unit: "問" });
  });

  it("知らない形式は、形式名のまま出す", () => {
    const s = summary();
    s.types.push({ type: "new-type", skill: "reading", week: totals(1, 60, 1, 1), month: totals() });
    expect(buildWeeklyReport(s).types.find((t) => t.type === "new-type")?.label).toBe("new-type");
  });

  it("古いバックエンドの応答(形式別に今週の値が無い)でも、技能別と日別は出せる", () => {
    const s = summary();
    s.types = [{ type: "toeic-part2", month: totals(2, 100, 1, 2) }];
    const report = buildWeeklyReport(s);
    expect(report.types).toEqual([]);
    expect(report.totalSeconds).toBe(1500 + 900 + 1800 + 600 + 1200);
  });

  it("合計は、技能別の時間の合計", () => {
    // 物語(読書)の1200秒も、単独の技能として合計に入る
    expect(buildWeeklyReport(summary()).totalSeconds).toBe(6000);
  });
});

describe("weakTypes(弱点)", () => {
  it("今週: 5問以上解いて正答率が80%未満の形式を、正答率が低い順に出す(少数の問題や正誤のない形式は除く)", () => {
    const weak = weakTypes(buildWeeklyReport(summary()), "week");
    // Part 3 は今週3問だけ(2/3)、英検の意見論述は正誤なし、物語は 5/6=83% で対象外
    expect(weak.map((t) => t.type)).toEqual(["toeic-part2", "wordbook-choice"]);
  });

  it("直近30日: 10問以上解いた形式から、同じ基準で出す(母数が増えるので、今週は少なかった Part 3 も入る)", () => {
    const weak = weakTypes(buildWeeklyReport(summary()), "month");
    // Part 3 は 5/12=42%、Part 2 は 36/60=60%、単語帳 4択は 60/80=75%。物語は 9/10=90% で対象外
    expect(weak.map((t) => t.type)).toEqual(["toeic-part3", "toeic-part2", "wordbook-choice"]);
  });

  it("基準ちょうど: 問題数が基準に届けば入り、正答率は80%ちょうどなら入らない", () => {
    const s = summary();
    s.types = [
      { type: "toeic-part2", skill: "listening", week: totals(1, 100, 3, 5), month: totals(1, 100, 3, 5) }, // 5問・60%: 入る
      { type: "toeic-part3", skill: "listening", week: totals(1, 100, 3, 4), month: totals(1, 100, 3, 4) }, // 4問: 入らない
      { type: "toeic-part4", skill: "listening", week: totals(1, 100, 4, 5), month: totals(1, 100, 4, 5) }, // 80%ちょうど: 入らない
    ];
    expect(weakTypes(buildWeeklyReport(s), "week").map((t) => t.type)).toEqual(["toeic-part2"]);
    // 30日は10問から。5問では入らない
    expect(weakTypes(buildWeeklyReport(s), "month")).toEqual([]);
  });

  it("limit で件数を絞れる", () => {
    expect(weakTypes(buildWeeklyReport(summary()), "week", 1).map((t) => t.type)).toEqual(["toeic-part2"]);
  });

  it("形式別の正答は、直近30日から直近7日を引いた「それ以前」も持つ", () => {
    const part2 = buildWeeklyReport(summary()).formats.find((f) => f.type === "toeic-part2")!;
    expect(part2).toMatchObject({ weekCount: 27, monthCount: 60, priorCount: 33 });
    expect(part2.priorAccuracy).toBeCloseTo(18 / 33);
    // 英検の意見論述(正誤のない技能)は持たない
    expect(buildWeeklyReport(summary()).formats.some((f) => f.type === "eiken-opinion")).toBe(false);
  });
});

describe("trendOf(練習のあとの変化)", () => {
  const fmt = (type: string) => buildWeeklyReport(summary()).formats.find((f) => f.type === type)!;

  it("直近7日の正答率から、それ以前の正答率を引いた差を出す", () => {
    // Part 2: 直近7日 18/27=67%、それ以前 (36-18)/(60-27)=18/33=55%
    expect(trendOf(fmt("toeic-part2"))).toMatchObject({ delta: 12 });
    // 単語帳 4択: 直近7日 30/40=75%、それ以前 30/40=75%
    expect(trendOf(fmt("wordbook-choice"))?.delta).toBe(0);
  });

  it("下がったときは負の値になる", () => {
    const f = { ...fmt("toeic-part2"), weekAccuracy: 0.4, priorAccuracy: 0.7 };
    expect(trendOf(f)?.delta).toBe(-30);
  });

  it("どちらかが5問に満たない(Part 3 は今週3問)・片方が無いときは出さない", () => {
    expect(trendOf(fmt("toeic-part3"))).toBeNull();
    expect(trendOf({ ...fmt("toeic-part2"), priorAccuracy: null })).toBeNull();
    expect(trendOf({ ...fmt("toeic-part2"), weekAccuracy: null })).toBeNull();
  });
});

describe("formatDuration", () => {
  it.each([
    [0, "0分"],
    [20, "1分未満"],
    [60, "1分"],
    [2700, "45分"],
    [3600, "1時間"],
    [3900, "1時間5分"],
  ])("%i秒は「%s」", (seconds, expected) => {
    expect(formatDuration(seconds)).toBe(expected);
  });
});

describe("jstDate", () => {
  it("日本時間の0時に切り替わる", () => {
    expect(jstDate(Date.UTC(2026, 10, 17, 14, 59, 59))).toBe("2026-11-17");
    expect(jstDate(Date.UTC(2026, 10, 17, 15, 0, 0))).toBe("2026-11-18");
  });
});

describe("保存した今週の学習", () => {
  beforeEach(() => localStorage.clear());

  it("同じ日のうちは読み出せ、日付が変わったら使わない", () => {
    const report = buildWeeklyReport(summary());
    saveWeeklyReport(report);
    expect(loadSavedWeeklyReport("2026-11-17")?.totalSeconds).toBe(report.totalSeconds);
    expect(loadSavedWeeklyReport("2026-11-18")).toBeNull();
  });

  it("形式別の正答(formats)が無い古い保存は使わない", () => {
    const old: Record<string, unknown> = { ...buildWeeklyReport(summary()) };
    delete old.formats;
    localStorage.setItem("englishApp.weeklyReport", JSON.stringify(old));
    expect(loadSavedWeeklyReport("2026-11-17")).toBeNull();
  });

  it("壊れた内容は無視する", () => {
    localStorage.setItem("englishApp.weeklyReport", "{broken");
    expect(loadSavedWeeklyReport("2026-11-17")).toBeNull();
    localStorage.setItem("englishApp.weeklyReport", JSON.stringify({ date: "2026-11-17" }));
    expect(loadSavedWeeklyReport("2026-11-17")).toBeNull();
  });
});
