// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import { isSectionClosed, parseClosedSections, saveSectionClosed } from "./homeSections";

beforeEach(() => localStorage.clear());

describe("parseClosedSections", () => {
  it("何も保存していない・壊れた値は、すべて開く(空)", () => {
    expect(parseClosedSections(null)).toEqual([]);
    expect(parseClosedSections("not json")).toEqual([]);
    expect(parseClosedSections('{"a":1}')).toEqual([]);
  });

  it("文字列以外の要素は捨てる", () => {
    expect(parseClosedSections('["試験対策",1,null]')).toEqual(["試験対策"]);
  });
});

describe("saveSectionClosed", () => {
  it("閉じた区分を覚え、開き直すと外す。ほかの区分には影響しない", () => {
    saveSectionClosed("試験対策", true);
    saveSectionClosed("語彙・文法", true);
    expect(isSectionClosed("試験対策")).toBe(true);
    expect(isSectionClosed("語彙・文法")).toBe(true);

    saveSectionClosed("試験対策", false);
    expect(isSectionClosed("試験対策")).toBe(false);
    expect(isSectionClosed("語彙・文法")).toBe(true);
  });

  it("同じ区分を2回閉じても重複しない", () => {
    saveSectionClosed("試験対策", true);
    saveSectionClosed("試験対策", true);
    expect(parseClosedSections(localStorage.getItem("homeSectionsClosed"))).toEqual(["試験対策"]);
  });
});
