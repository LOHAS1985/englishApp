import { describe, expect, it } from "vitest";
import { CHAPTERS } from "../../content/grammarBook/chapters";
import { BOOK_PARTS, chaptersOf, nextChapter, summarize } from "./bookOverview";
import type { Progress } from "./bookProgress";

const all = () => true;

describe("部の分け方", () => {
  it("全24章が、どれか1つの部にちょうど1回ずつ入る(順番も目次どおり)", () => {
    const nos = BOOK_PARTS.flatMap((p) => p.nos);
    expect(nos).toEqual(CHAPTERS.map((c) => c.no));
    expect(BOOK_PARTS.flatMap(chaptersOf)).toHaveLength(CHAPTERS.length);
  });
});

describe("nextChapter(次に読む章)", () => {
  it("何も読んでいなければ、最初の章。しおりは無いので続きではない", () => {
    expect(nextChapter({}, all)).toMatchObject({ chapter: { no: 1 }, resume: false });
  });

  it("読み終えた章は飛ばし、読み終えていない最初の章を選ぶ", () => {
    const progress: Progress = { "parts-of-speech": { read: true }, sentence: { read: true } };
    expect(nextChapter(progress, all)?.chapter.no).toBe(3);
  });

  it("しおりを挟んだまま読み終えていない章があれば、そこから続ける(番号が小さい方)", () => {
    const progress: Progress = {
      noun: { read: true },
      tense: { bookmark: { page: 2, total: 9 } },
      modal: { bookmark: { page: 1, total: 8 } },
    };
    expect(nextChapter(progress, all)).toMatchObject({ chapter: { id: "tense" }, resume: true });
  });

  it("読み終えた章のしおりは続きにしない。内容がまだ無い章は選ばない", () => {
    expect(nextChapter({ noun: { read: true, bookmark: { page: 1, total: 4 } } }, all)?.chapter.no).toBe(1);
    expect(nextChapter({}, (id) => id === "tense")?.chapter.id).toBe("tense");
  });

  it("全部読み終えていれば(読める章がなければ)null", () => {
    const done = Object.fromEntries(CHAPTERS.map((c) => [c.id, { read: true }]));
    expect(nextChapter(done, all)).toBeNull();
    expect(nextChapter({}, () => false)).toBeNull();
  });
});

describe("summarize(集計)", () => {
  it("読了数・未読数・準備中の数・確認問題の正答率(正解数の合計/問題数の合計)を出す", () => {
    const progress: Progress = {
      noun: { read: true, quizBest: 8, quizTotal: 10 },
      article: { read: true, quizBest: 6, quizTotal: 10 },
      tense: { quizBest: 10, quizTotal: 10 },
    };
    const s = summarize(progress, (id) => id !== "relative" && id !== "voice");
    expect(s).toEqual({ read: 2, total: 24, unread: 20, preparing: 2, quizPercent: 80 });
  });

  it("確認問題を解いていなければ、正答率は null", () => {
    expect(summarize({}, all).quizPercent).toBeNull();
    expect(summarize({ noun: { quizBest: 0, quizTotal: 0 } }, all).quizPercent).toBeNull();
  });
});
