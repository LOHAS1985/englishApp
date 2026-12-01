import { describe, expect, it } from "vitest";
import type { Idiom } from "../../api/client";
import { buildChoiceOptions, hintOf, isFillCorrect, normalizePhrase, pickIdiom } from "./idiomQuiz";

const idiom = (id: string, phrase: string, meaningJa: string, category = "句動詞"): Idiom => ({
  id,
  phrase,
  meaningJa,
  example: `We ${phrase}.`,
  exampleJa: "訳",
  category,
  level: "TOEIC",
});

const all = [
  idiom("i001", "put up with", "〜を我慢する"),
  idiom("i002", "call off", "〜を中止する"),
  idiom("i003", "carry out", "〜を実行する"),
  idiom("i004", "turn down", "〜を断る"),
  idiom("i005", "in charge of", "〜を担当して", "ビジネス"),
];
const noRand = () => 0;

describe("穴埋めの答え合わせとヒント", () => {
  it("大文字小文字・余分な空白・文末の記号は無視し、綴りの違いは不正解", () => {
    expect(normalizePhrase("  Put  UP with. ")).toBe("put up with");
    expect(isFillCorrect(all[0], "PUT UP WITH")).toBe(true);
    expect(isFillCorrect(all[0], "put up whit")).toBe(false);
    expect(isFillCorrect(all[0], "")).toBe(false);
  });

  it("ヒントは語ごとの頭文字と文字数", () => {
    expect(hintOf("follow up on")).toBe("f_____ u_ o_");
  });
});

describe("buildChoiceOptions", () => {
  it("正解を含む4つで、同じ意味は重ならず、同じ種類の誤答を優先する", () => {
    const options = buildChoiceOptions(all[0], all, noRand);
    expect(options).toHaveLength(4);
    expect(options.some((o) => o.idiomId === "i001")).toBe(true);
    expect(new Set(options.map((o) => o.text)).size).toBe(4);
    // 句動詞が4つ(正解+同じ種類3つ)あるので、種類の違う i005 は入らない
    expect(options.some((o) => o.idiomId === "i005")).toBe(false);
  });

  it("同じ種類が足りなければ、ほかの種類から補う。意味が同じ誤答は除く", () => {
    const list = [all[0], all[4], idiom("i006", "x y", "〜を我慢する"), idiom("i007", "a b", "別の意味", "慣用句"), idiom("i008", "c d", "もう一つ", "慣用句")];
    const options = buildChoiceOptions(list[0], list, noRand);
    expect(options).toHaveLength(4);
    expect(options.filter((o) => o.text === "〜を我慢する")).toHaveLength(1);
  });
});

describe("pickIdiom", () => {
  const rows = (itemId: string, correct: boolean) => ({ itemId, questionNo: 1, correct });

  it("ホームに戻るまでに出したものは出さない。出し切ったら null", () => {
    const seen = new Set(["i001", "i002", "i003", "i004"]);
    expect(pickIdiom(all, "choice", [], seen, noRand)?.id).toBe("i005");
    expect(pickIdiom(all, "choice", [], new Set(all.map((i) => i.id)), noRand)).toBeNull();
  });

  it("直近で間違えたものが出やすく、直近で正解したものは出にくい(重み 4 / 3 / 1)", () => {
    const history = [rows("i002:choice", false), rows("i001:choice", true)];
    // 重み: i001=1, i002=4, i003=3, i004=3, i005=3 → 合計14。乱数 0.1 → 1.4 を超える i002
    expect(pickIdiom(all, "choice", history, new Set(), () => 0.1)?.id).toBe("i002");
    // 形式が違えば、履歴は影響しない
    expect(pickIdiom(all, "fill", history, new Set(), noRand)?.id).toBe("i001");
  });
});
