import { describe, expect, it } from "vitest";
import { filterByReason, parseReasons, reasonKey, summarizeReasons, withReason, type ReasonMap } from "./mistakeReasons";

describe("間違えた理由", () => {
  it("技能・問題ID・設問番号でキーを作る", () => {
    expect(reasonKey("listening", "l0001", 2)).toBe("listening:l0001#2");
  });

  it("同じ理由をもう一度選ぶと外し、別の理由なら置き換える", () => {
    const key = reasonKey("grammar", "g0001", 1);
    const first = withReason({}, key, "word");
    expect(first).toEqual({ [key]: "word" });
    expect(withReason(first, key, "grammar")).toEqual({ [key]: "grammar" });
    expect(withReason(first, key, "word")).toEqual({});
  });

  it("保存された値が壊れていても空から始め、知らない理由は捨てる", () => {
    expect(parseReasons(null)).toEqual({});
    expect(parseReasons("{")).toEqual({});
    expect(parseReasons("[1]")).toEqual({});
    expect(parseReasons(JSON.stringify({ "grammar:g0001#1": "word", "grammar:g0002#1": "nope", "x": 3 }))).toEqual({ "grammar:g0001#1": "word" });
  });

  const MISTAKES = [
    { itemId: "l0001", questionNos: [1, 3] },
    { itemId: "l0002", questionNos: [2] },
  ];
  const MAP: ReasonMap = {
    "listening:l0001#1": "listen",
    "listening:l0001#3": "word",
    "listening:l0002#2": "listen",
    // 一覧に出ない(いま間違えていない)設問の理由は数えない
    "listening:l0009#1": "guess",
  };

  it("理由ごとの設問数を多い順に数え、書いていない設問も数える", () => {
    const summary = summarizeReasons("listening", MISTAKES, MAP);
    expect(summary.counts).toEqual([
      { reason: "listen", count: 2 },
      { reason: "word", count: 1 },
    ]);
    expect(summary.untagged).toBe(0);

    const partial = summarizeReasons("listening", MISTAKES, { "listening:l0001#1": "listen" });
    expect(partial.counts).toEqual([{ reason: "listen", count: 1 }]);
    expect(partial.untagged).toBe(2);
  });

  it("理由で絞ると、その理由の設問だけが残り、設問が無くなった問題は出さない", () => {
    expect(filterByReason("listening", MISTAKES, MAP, null)).toEqual(MISTAKES);
    expect(filterByReason("listening", MISTAKES, MAP, "listen")).toEqual([
      { itemId: "l0001", questionNos: [1] },
      { itemId: "l0002", questionNos: [2] },
    ]);
    expect(filterByReason("listening", MISTAKES, MAP, "word")).toEqual([{ itemId: "l0001", questionNos: [3] }]);
    expect(filterByReason("listening", MISTAKES, MAP, "time")).toEqual([]);
  });
});
