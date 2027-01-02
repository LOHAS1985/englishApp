import { describe, expect, it } from "vitest";
import type { DictationHistoryItem, DictationSet } from "../../api/dictation";
import { grade, isAllCorrect, joinBlanks, missedWords, pickSet, slots, tokens } from "./dictationGrade";

// バックエンドの DictationGraderTests と同じ例
describe("grade", () => {
  it("大文字・小文字、句読点、数字の書き方を区別しない", () => {
    // 数は採点しないので、書き方(twelve と 12)は問わず、英文の語の数にも入らない
    expect(grade("About twelve.", "about 12")).toMatchObject({ correctWords: 1, totalWords: 1 });
    expect(isAllCorrect(grade("Hi, Daniel.", "hi daniel"))).toBe(true);
    expect(isAllCorrect(grade("I’m trying.", "I'm trying"))).toBe(true);
    expect(isAllCorrect(grade("It costs $1,000.", "it costs 1000"))).toBe(true);
  });

  it("順番を保って一致する語を数え、抜けた語と余分な語に印を付ける", () => {
    const g = grade("They have their quarterly review then.", "they have the quarter review then");
    expect(g.correctWords).toBe(4);
    expect(g.totalWords).toBe(6);
    expect(g.expected.filter((e) => !e.ok).map((e) => e.token.display)).toEqual(["their", "quarterly"]);
    expect(g.typed.filter((t) => !t.ok).map((t) => t.token.display)).toEqual(["the", "quarter"]);
    expect(grade("a b c", "c b a").correctWords).toBe(1);
    expect(grade("Not great.", "").correctWords).toBe(0);
  });

  it("名前(採点しない語)は、英文からも書き取った文からも除いて数え、位置は残す", () => {
    const names = ["daniel", "park"];
    // つづりを間違えても、書かなくても、英文の語の数から外れている
    expect(isAllCorrect(grade("Hi, Daniel.", "hi", names))).toBe(true);
    expect(grade("Hi, Daniel.", "hi daniel", names)).toMatchObject({ correctWords: 1, totalWords: 1 });
    expect(grade("Ms. Park's car is here.", "ms car is here", names).totalWords).toBe(4);
    const g = grade("Hi, Daniel.", "hi", names);
    expect(g.expected.map((e) => [e.token.display, e.skipped ?? false])).toEqual([["Hi", false], ["Daniel", true]]);
    expect(grade("Hi, Daniel.", "hello", names).correctWords).toBe(0);
  });

  it("数・1文字・略語・言いよどみの音は、語の形から採点しない", () => {
    // 数は書き方(3:30・three thirty)を問わず外す。a と I は語なので採点する
    expect(grade("Meet me at 3:30 in Room B.", "meet me at in room").totalWords).toBe(5);
    expect(grade("Meet me at three thirty.", "meet me at").totalWords).toBe(3);
    expect(grade("It costs $1,000 a month.", "it costs a month")).toMatchObject({ correctWords: 4, totalWords: 4 });
    expect(grade("I spell it B-O-B.", "i spell it").totalWords).toBe(3);
    expect(grade("The meeting is at 10 A.M. sharp.", "the meeting is at sharp").totalWords).toBe(5);
    expect(grade("Oh, hmm. I see.", "i see").totalWords).toBe(2);
    expect(grade("Oh, hmm. I see.", "").expected.filter((e) => e.skipped).map((e) => e.token.display)).toEqual(["Oh", "hmm"]);
  });

  it("表示用の語は元の形のまま残す", () => {
    expect(tokens("Hi, Daniel. It's 3.5 percent.").map((t) => t.display)).toEqual(["Hi", "Daniel", "It's", "3.5", "percent"]);
  });
});

describe("空欄の答え", () => {
  const names = ["daniel"];

  it("採点しない語(名前・数など)は枠に最初から入り、ほかは空欄になる", () => {
    expect(slots("Hmm, call Daniel at 3 p.m. today.", names).map((s) => [s.token.display, s.skipped])).toEqual([
      ["Hmm", true], ["call", false], ["Daniel", true], ["at", false], ["3", true], ["p.m", true], ["today", false],
    ]);
    expect(joinBlanks(slots("Hi, Daniel.", names), ["hi"])).toBe("hi|Daniel");
  });

  // バックエンドの DictationGraderTests と同じ例
  it("空欄の位置どうしで比べ、別の空欄に入れた語は正解にしない", () => {
    expect(grade("I have a job.", "I|have|a|job")).toMatchObject({ correctWords: 4, totalWords: 4 });
    const g = grade("I have a job.", "I|a||job");
    expect(g.expected.map((e) => e.ok)).toEqual([true, false, false, true]);
    expect(grade("the cat the dog", "cat|the|dog|").correctWords).toBe(0);
    expect(grade("Hi, Daniel.", "hi|Daniel", names)).toMatchObject({ correctWords: 1, totalWords: 1 });
  });
});

describe("pickSet", () => {
  const set = (setId: string, type: string): DictationSet => ({ setId, type, difficulty: 3, title: null, sentences: [] });
  const sets = [set("l1", "toeic-part3"), set("l2", "eiken-part1"), set("l3", "toeic-part4")];

  it("選んだまとまりの、まだ出していないセットから選ぶ", () => {
    expect(pickSet(sets, "toeic", new Set(["l1"]), () => 0)?.setId).toBe("l3");
    expect(pickSet(sets, "eiken", new Set(), () => 0)?.setId).toBe("l2");
    expect(pickSet(sets, "toeic", new Set(["l1", "l3"]))).toBeNull();
  });
});

describe("missedWords", () => {
  it("聞き取れなかった語を多い順に数える", () => {
    const h = (expected: string, typed: string): DictationHistoryItem => ({
      setId: "l1", sentenceIndex: 0, expected, typed, correctWords: 0, totalWords: 0, plays: 1, answeredAt: "",
    });
    const list = missedWords([h("I can't go.", "I go"), h("We can't stay.", "we stay"), h("Go now.", "go")]);
    expect(list[0]).toEqual({ word: "can't", count: 2 });
    expect(list).toContainEqual({ word: "now", count: 1 });
  });

  it("採点しない語(名前)は数えない", () => {
    const item: DictationHistoryItem = {
      setId: "l1", sentenceIndex: 0, expected: "Hi, Daniel.", typed: "", correctWords: 0, totalWords: 1, plays: 1, answeredAt: "",
    };
    expect(missedWords([item], 20, new Map([["l1", ["daniel"]]])).map((m) => m.word)).toEqual(["hi"]);
    expect(missedWords([item]).map((m) => m.word).sort()).toEqual(["daniel", "hi"]);
  });
});

describe("pickSet(形式を分けない)", () => {
  const set = (setId: string, type: string): DictationSet => ({ setId, type, difficulty: 3, title: null, sentences: [] });

  it("all は TOEIC も英検もまとめて、まだ出していないセットから選ぶ", () => {
    const sets = [set("l1", "toeic-part3"), set("l2", "eiken-part1")];
    expect(pickSet(sets, "all", new Set(["l1"]), () => 0)?.setId).toBe("l2");
    expect(pickSet(sets, "all", new Set(), () => 0.9)?.setId).toBe("l2");
    expect(pickSet(sets, "all", new Set(["l1", "l2"]))).toBeNull();
  });
});

describe("pickSet(前回間違えたセットの出し直し)", () => {
  const sets = ["a", "b", "c", "d", "e"].map((setId) => ({
    setId,
    type: "toeic-part3",
    difficulty: null,
    title: null,
    sentences: [],
  }));
  const done = (itemId: string, correct: boolean) => ({ itemId, correct });
  const attempts = [done("b", true), done("c", true), done("d", true), done("a", false)];

  it("未解答がある間は約3%で出し直し、ホームに戻るまでに出したものは出し直さない", () => {
    expect(pickSet(sets, "all", new Set(), () => 0.029, attempts)?.setId).toBe("a");
    expect(pickSet(sets, "all", new Set(), () => 0.03, attempts)?.setId).not.toBe("a");
    expect(pickSet(sets, "all", new Set(["a"]), () => 0, attempts)?.setId).not.toBe("a");
  });
});
