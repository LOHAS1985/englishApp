import { describe, expect, it } from "vitest";
import type { DictationHistoryItem, DictationSet } from "../../api/dictation";
import { grade, isAllCorrect, missedWords, pickSet, tokens } from "./dictationGrade";

// バックエンドの DictationGraderTests と同じ例
describe("grade", () => {
  it("大文字・小文字、句読点、数字の書き方を区別しない", () => {
    expect(grade("About twelve.", "about 12").correctWords).toBe(2);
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

  it("表示用の語は元の形のまま残す", () => {
    expect(tokens("Hi, Daniel. It's 3.5 percent.").map((t) => t.display)).toEqual(["Hi", "Daniel", "It's", "3.5", "percent"]);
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
