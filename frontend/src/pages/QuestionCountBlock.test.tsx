// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { examBreakdown } from "../shared/questionCounts";
import QuestionCountBlock from "./QuestionCountBlock";

afterEach(cleanup);

describe("試験ごとの問題数の表", () => {
  it("区分・セット・問題数の列で、パートごとの数を出す", () => {
    render(<QuestionCountBlock exam="toeic" title="TOEIC" />);
    const table = screen.getByRole("table");
    for (const h of ["区分", "セット", "問題数"]) expect(within(table).getByRole("columnheader", { name: h })).toBeTruthy();

    const part2 = examBreakdown("toeic").listening[1];
    const row = within(table).getByRole("row", { name: new RegExp(`^Part 2 応答 ${part2.sets!.toLocaleString("ja-JP")} ${part2.count.toLocaleString("ja-JP")}`) });
    expect(row).toBeTruthy();
  });

  it("セットの無い文法(Part 5)は「-」と出す", () => {
    render(<QuestionCountBlock exam="toeic" title="TOEIC" />);
    expect(screen.getByRole("row", { name: /^Part 5 短文穴埋め - / })).toBeTruthy();
  });
});
