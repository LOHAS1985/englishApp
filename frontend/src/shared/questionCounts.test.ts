import { describe, expect, it } from "vitest";
import { QUESTION_COUNTS, examBreakdown, examQuestionCounts, examSummary, totalQuestions, type QuestionCounts } from "./questionCounts";

const counts: QuestionCounts = {
  grammar: 1000,
  vocab: 1500,
  idioms: 200,
  listening: { "toeic-part1": 50, "toeic-part2": 130, "eiken-part1": 170 },
  reading: { "toeic-part6": 400, "toeic-part7": 300, "eiken-cloze": 60 },
  listeningSets: { "toeic-part1": 50, "toeic-part2": 26, "eiken-part1": 170 },
  readingSets: { "toeic-part6": 100, "toeic-part7": 80, "eiken-cloze": 20 },
};

describe("試験ごとの問題数", () => {
  it("TOEIC は Part 5(文法)・Part 6・Part 7 をリーディングに数える", () => {
    expect(examQuestionCounts("toeic", counts)).toEqual({ listening: 180, reading: 1700 });
  });

  it("英検は大問1(語彙)・大問2・大問3 をリーディングに数える", () => {
    expect(examQuestionCounts("eiken", counts)).toEqual({ listening: 170, reading: 1560 });
  });

  it("要約は桁区切りで出す", () => {
    expect(examSummary("toeic", counts)).toBe("リスニング 180問・リーディング 1,700問");
  });

  it("ビルドで数えた同梱の問題数が入っている", () => {
    expect(QUESTION_COUNTS.grammar).toBeGreaterThan(0);
    expect(QUESTION_COUNTS.idioms).toBeGreaterThan(0);
    expect(examQuestionCounts("toeic").listening).toBeGreaterThan(0);
    expect(examQuestionCounts("eiken").reading).toBeGreaterThan(0);
  });
});

describe("パート別の問題数", () => {
  it("リスニング・リーディングのパート別の合計が、試験ごとの問題数と合う", () => {
    for (const exam of ["toeic", "eiken"] as const) {
      const b = examBreakdown(exam);
      const c = examQuestionCounts(exam);
      expect(b.listening.reduce((n, p) => n + p.count, 0)).toBe(c.listening);
      expect(b.reading.reduce((n, p) => n + p.count, 0)).toBe(c.reading);
    }
  });

  it("総問題数は2つの試験の合計", () => {
    expect(totalQuestions(counts)).toBe(180 + 1700 + 170 + 1560);
  });
});

describe("パート別のセット数", () => {
  it("読解・リスニングはセット数を持ち、文法・語彙はセットが無い(null)", () => {
    const toeic = examBreakdown("toeic", counts);
    expect(toeic.listening[1]).toEqual({ label: "Part 2 応答", count: 130, sets: 26 });
    expect(toeic.reading[0]).toEqual({ label: "Part 5 短文穴埋め", count: 1000, sets: null });
    expect(toeic.reading[2].sets).toBe(80);
    expect(examBreakdown("eiken", counts).reading[0].sets).toBeNull();
  });

  it("1セットに複数の設問が付く形式は、問題数がセット数より多い", () => {
    for (const exam of ["toeic", "eiken"] as const) {
      const b = examBreakdown(exam);
      for (const p of [...b.listening, ...b.reading]) if (p.sets !== null) expect(p.count).toBeGreaterThanOrEqual(p.sets);
    }
  });
});
