import { describe, expect, it } from "vitest";
import type { StoryProgress, StorySummary } from "../../api/client";
import {
  completedCount,
  hasStarted,
  isFinished,
  resumePoint,
  totalWords,
  withBookmark,
  withCompletion,
  latestReading,
  matchesQuery,
  statusOf,
} from "./storyRules";

const story: StorySummary = {
  id: "st001",
  title: "The Gift of the Magi",
  titleJa: "賢者の贈り物",
  author: "O. Henry",
  year: 1905,
  genre: "drama",
  parts: [
    { no: 1, words: 670, paragraphs: 7 },
    { no: 2, words: 620, paragraphs: 6 },
    { no: 3, words: 600, paragraphs: 6 },
  ],
};

const progress = (overrides: Partial<StoryProgress> = {}): StoryProgress => ({
  storyId: "st001",
  bookmarkPart: 1,
  bookmarkParagraph: 0,
  completedParts: [],
  updatedAt: "2026-11-30T10:00:00",
  ...overrides,
});

describe("続きから読む位置", () => {
  it("読み始めていなければ最初の話の先頭", () => {
    expect(resumePoint(story, undefined)).toEqual({ part: 1, paragraph: 0 });
  });

  it("しおりがあればその話のその段落", () => {
    expect(resumePoint(story, progress({ bookmarkPart: 2, bookmarkParagraph: 3 }))).toEqual({ part: 2, paragraph: 3 });
  });

  it("しおりが物語に無い話を指していたら、読み終えていない最初の話の先頭", () => {
    expect(resumePoint(story, progress({ bookmarkPart: 9, completedParts: [1] }))).toEqual({ part: 2, paragraph: 0 });
  });
});

describe("読了と進み", () => {
  it("読み終えた話の数と、全部読み終えたか", () => {
    expect(completedCount(story, progress({ completedParts: [1, 9] }))).toBe(1);
    expect(isFinished(story, progress({ completedParts: [1, 2] }))).toBe(false);
    expect(isFinished(story, progress({ completedParts: [1, 2, 3] }))).toBe(true);
    expect(isFinished(story, undefined)).toBe(false);
  });

  it("読み始めているかは、しおりを動かしたか1話でも読み終えたか", () => {
    expect(hasStarted(undefined)).toBe(false);
    expect(hasStarted(progress())).toBe(false);
    expect(hasStarted(progress({ bookmarkParagraph: 2 }))).toBe(true);
    expect(hasStarted(progress({ completedParts: [1] }))).toBe(true);
  });

  it("語数は話の語数の合計", () => {
    expect(totalWords(story)).toBe(1890);
  });
});

describe("画面への先行反映", () => {
  it("しおりを付けると、その物語の位置だけ変わる(無ければ作る)", () => {
    const other = progress({ storyId: "st002", bookmarkPart: 4 });
    const next = withBookmark([other], "st001", 2, 3, "now");
    expect(next.find((p) => p.storyId === "st001")).toMatchObject({ bookmarkPart: 2, bookmarkParagraph: 3 });
    expect(next.find((p) => p.storyId === "st002")?.bookmarkPart).toBe(4);
  });

  it("読み終えたら読了に入れ、しおりを次の話の先頭へ進める", () => {
    const next = withCompletion([progress({ bookmarkParagraph: 4 })], "st001", 1, 2, "now");
    expect(next[0]).toMatchObject({ completedParts: [1], bookmarkPart: 2, bookmarkParagraph: 0 });
  });

  it("最後の話を読み終えたら、しおりはそのまま。同じ話を重ねて入れても1つ", () => {
    const start = [progress({ bookmarkPart: 3, bookmarkParagraph: 2, completedParts: [1, 2, 3] })];
    const next = withCompletion(start, "st001", 3, null, "now");
    expect(next[0]).toMatchObject({ completedParts: [1, 2, 3], bookmarkPart: 3, bookmarkParagraph: 2 });
  });
});

describe("一覧の絞り込み", () => {
  const prog = (over: Partial<StoryProgress> = {}): StoryProgress => ({
    storyId: "st001", bookmarkPart: 1, bookmarkParagraph: 0, completedParts: [], updatedAt: "2026-12-01T10:00:00", ...over,
  });

  it("読書の状況: 未読・読書中・読了", () => {
    expect(statusOf(story, undefined)).toBe("unread");
    expect(statusOf(story, prog({ completedParts: [1] }))).toBe("reading");
    expect(statusOf(story, prog({ bookmarkParagraph: 2 }))).toBe("reading");
    expect(statusOf(story, prog({ completedParts: story.parts.map((p) => p.no) }))).toBe("done");
  });

  it("題名・日本語題・著者・番号(7 / 007 / No.7)で探せる。空は全件", () => {
    expect(matchesQuery(story, "")).toBe(true);
    expect(matchesQuery(story, "magi")).toBe(true);
    expect(matchesQuery(story, "賢者")).toBe(true);
    expect(matchesQuery(story, "henry")).toBe(true);
    for (const q of ["1", "001", "No.1", "no 1"]) expect(matchesQuery(story, q)).toBe(true);
    expect(matchesQuery(story, "2")).toBe(false);
    expect(matchesQuery(story, "zzz")).toBe(false);
  });

  it("続きから: 読書中のうち最近に読んだものを選ぶ。読書中が無ければ undefined", () => {
    const b: StorySummary = { ...story, id: "st002", title: "B" };
    const list = [prog({ completedParts: [1], updatedAt: "2026-12-01T10:00:00" }), prog({ storyId: "st002", completedParts: [1], updatedAt: "2026-12-05T10:00:00" })];
    expect(latestReading([story, b], list)?.id).toBe("st002");
    expect(latestReading([story, b], [])).toBeUndefined();
  });
});
