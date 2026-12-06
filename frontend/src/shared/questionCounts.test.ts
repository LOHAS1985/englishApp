import { describe, expect, it } from "vitest";
import { QUESTION_COUNTS, examQuestionCounts, examSummary, type QuestionCounts } from "./questionCounts";

const counts: QuestionCounts = {
  grammar: 1000,
  vocab: 1500,
  idioms: 200,
  listening: { "toeic-part1": 50, "toeic-part2": 130, "eiken-part1": 170 },
  reading: { "toeic-part6": 400, "toeic-part7": 300, "eiken-cloze": 60 },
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
