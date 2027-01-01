import { describe, expect, it } from "vitest";
import type { Idiom } from "../../api/client";
import REAL from "../../generated/idioms.json";
import {
  ALL,
  blankOf,
  buildChoiceOptions,
  distinct,
  fillHint,
  filterIdioms,
  isFillCorrect,
  normalizeAnswer,
  plainExample,
  similarMeaning,
  splitAtBlank,
  splitEmphasis,
  markPhrase,
} from "./idiomRules";

const idiom = (id: string, phrase: string, extra: Partial<Idiom> = {}): Idiom => ({
  id,
  phrase,
  meaningJa: "意味",
  example: `We ${phrase} today.`,
  exampleJa: "今日それをする。",
  category: "句動詞",
  level: "TOEIC",
  difficulty: 2,
  ...extra,
});

const list = [
  idiom("i001", "follow up on", { meaningJa: "〜のフォローをする", level: "TOEIC", category: "ビジネス" }),
  idiom("i002", "put up with", { meaningJa: "〜を我慢する", level: "英検準1級", category: "句動詞" }),
  idiom("i003", "under the weather", { meaningJa: "体調がすぐれない", level: "物語・会話", category: "口語・比喩" }),
];

describe("filterIdioms", () => {
  it("条件なしなら全部、試験・種類で絞れる", () => {
    expect(filterIdioms(list, { query: "", level: ALL, category: ALL })).toHaveLength(3);
    expect(filterIdioms(list, { query: "", level: "英検準1級", category: ALL }).map((i) => i.id)).toEqual(["i002"]);
    expect(filterIdioms(list, { query: "", level: ALL, category: "口語・比喩" }).map((i) => i.id)).toEqual(["i003"]);
  });

  it("語句・意味・例文で探せる(大文字小文字・前後の空白は無視)", () => {
    expect(filterIdioms(list, { query: "  PUT UP ", level: ALL, category: ALL }).map((i) => i.id)).toEqual(["i002"]);
    expect(filterIdioms(list, { query: "我慢", level: ALL, category: ALL }).map((i) => i.id)).toEqual(["i002"]);
    expect(filterIdioms(list, { query: "weather today", level: ALL, category: ALL }).map((i) => i.id)).toEqual(["i003"]);
    expect(filterIdioms(list, { query: "zzz", level: ALL, category: ALL })).toEqual([]);
  });
});

describe("distinct / splitEmphasis", () => {
  it("絞り込みの選択肢は、出てきた順に重複なし", () => {
    expect(distinct([...list, idiom("i004", "carry out")], "level")).toEqual(["TOEIC", "英検準1級", "物語・会話"]);
  });

  it("**で囲んだ部分だけを強調として分ける", () => {
    expect(splitEmphasis("We **put up with** it.")).toEqual([
      { text: "We ", bold: false },
      { text: "put up with", bold: true },
      { text: " it.", bold: false },
    ]);
    expect(splitEmphasis("plain")).toEqual([{ text: "plain", bold: false }]);
  });
});

describe("穴埋め", () => {
  const came = idiom("i010", "come up with", { example: "The team **came up with** a new idea." });

  it("空欄の答えは例文の **…** の部分(活用形)。印が無ければ原形", () => {
    expect(blankOf(came)).toBe("came up with");
    expect(blankOf(idiom("i011", "put up with"))).toBe("put up with");
    expect(plainExample(came.example)).toBe("The team came up with a new idea.");
    expect(splitAtBlank(came.example)).toEqual({ before: "The team ", after: " a new idea." });
  });

  it("活用形で答えれば正解。原形・空の答えは不正解。大文字小文字・空白・’は区別しない", () => {
    expect(isFillCorrect(came, "came up with")).toBe(true);
    expect(isFillCorrect(came, "  Came   UP with ")).toBe(true);
    expect(isFillCorrect(came, "come up with")).toBe(false);
    expect(isFillCorrect(came, "")).toBe(false);
    expect(normalizeAnswer("pull someone’s leg")).toBe("pull someone's leg");
  });

  it("ヒントは語ごとの頭文字と文字数(活用の形が分かる)", () => {
    expect(fillHint(came)).toBe("c___ u_ w___");
  });


  it("一覧の検索では、印の ** を外した例文で探せる", () => {
    expect(filterIdioms([came], { query: "team came up", level: ALL, category: ALL })).toHaveLength(1);
    expect(filterIdioms([came], { query: "**", level: ALL, category: ALL })).toHaveLength(0);
  });
});

describe("水準での絞り込み", () => {
  it("水準を選ぶとその水準だけ、ALL(省略も)なら絞らない", () => {
    const withLevels = [
      idiom("a", "alpha", { difficulty: 1 }),
      idiom("b", "beta", { difficulty: 3 }),
      idiom("c", "gamma", { difficulty: 3 }),
    ];
    const base = { query: "", level: ALL, category: ALL };
    expect(filterIdioms(withLevels, { ...base, difficulty: 3 }).map((i) => i.id)).toEqual(["b", "c"]);
    expect(filterIdioms(withLevels, { ...base, difficulty: ALL })).toHaveLength(3);
    expect(filterIdioms(withLevels, base)).toHaveLength(3);
  });
});

describe("buildChoiceOptions", () => {
  const mk = (id: string, meaningJa: string, category = "句動詞"): Idiom => ({
    id, phrase: id, meaningJa, example: `**${id}**`, exampleJa: "", category, level: "TOEIC", difficulty: 1,
  });
  it("正解を含む4つで、訳の重複がない", () => {
    const list = [mk("a", "訳1"), mk("b", "訳2"), mk("c", "訳3"), mk("d", "訳3"), mk("e", "訳5", "慣用句"), mk("f", "訳1")];
    const opts = buildChoiceOptions(list, list[0]);
    expect(opts).toHaveLength(4);
    expect(opts.some((o) => o.id === "a")).toBe(true);
    expect(new Set(opts.map((o) => o.meaningJa)).size).toBe(4);
  });
});

describe("近い意味の訳は誤答に入れない", () => {
  const mk = (id: string, meaningJa: string, category = "句動詞"): Idiom => ({
    id, phrase: id, meaningJa, example: `**${id}**`, exampleJa: "", category, level: "TOEIC", difficulty: 1,
  });

  it("同じ漢字の語を含む訳は、近い意味とみなす", () => {
    expect(similarMeaning("〜を中止する", "〜を中止にする")).toBe(true);
    expect(similarMeaning("〜を延期する", "〜を中止する")).toBe(false);
    expect(similarMeaning("〜に頼る", "〜に頼って暮らす")).toBe(false); // 漢字1文字だけの共通は見ない
  });

  it("「、」で区切った言い方のどれかが同じ訳も、近い意味とみなす(かなだけの訳)", () => {
    expect(similarMeaning("～するために、～できるように", "〜するために")).toBe(true);
    expect(similarMeaning("～について、～に関して", "〜に関して")).toBe(true);
    expect(similarMeaning("まるで～のように", "～のような")).toBe(false);
  });

  it("片方がもう片方を含む訳(上位の語と下位の語)は、近い意味とみなす", () => {
    expect(similarMeaning("キャスター", "（ニュース番組の）男性キャスター")).toBe(true);
    expect(similarMeaning("さらに", "〜をさらに追う")).toBe(true);
    expect(similarMeaning("ニュースキャスター", "男性キャスター")).toBe(true);
  });

  it("誤答どうしにも、近い意味の訳を並べない", () => {
    const list = [mk("answer", "〜を延期する"), mk("w", "キャスター"), mk("m", "男性キャスター"), mk("a", "〜を担当している"), mk("b", "〜を我慢する")];
    for (let n = 0; n < 30; n++) {
      const ids = buildChoiceOptions(list, list[0]).map((o) => o.id);
      expect(ids.includes("w") && ids.includes("m")).toBe(false);
      expect(ids).toHaveLength(4);
    }
  });

  it("近い意味の訳があっても、ほかに候補があれば誤答には使わない", () => {
    const list = [
      mk("answer", "〜を中止する"),
      mk("near", "〜を中止にする"),
      mk("a", "〜を延期する"),
      mk("b", "〜を担当している"),
      mk("c", "〜を我慢する"),
    ];
    for (let n = 0; n < 30; n++) {
      const ids = buildChoiceOptions(list, list[0]).map((o) => o.id);
      expect(ids).not.toContain("near");
      expect(ids).toHaveLength(4);
    }
  });

  it("候補が足りないときだけ、近い意味の訳も使って4つにそろえる", () => {
    const list = [mk("answer", "〜を中止する"), mk("near", "〜を中止にする"), mk("a", "〜を延期する"), mk("b", "〜を我慢する")];
    const ids = buildChoiceOptions(list, list[0]).map((o) => o.id);
    expect(ids.sort()).toEqual(["a", "answer", "b", "near"]);
  });

  it("同梱の全イディオムで、正解の訳と近い意味の訳が選択肢に混ざらない", () => {
    for (const i of REAL) {
      const options = buildChoiceOptions(REAL, i);
      expect(options).toHaveLength(4);
      for (const o of options) {
        for (const p of options) if (o.id !== p.id) expect(similarMeaning(o.meaningJa, p.meaningJa)).toBe(false);
      }
    }
    // 全語句(900語句あまり)の4択を作るので、CI では既定の5秒を超えることがある
  }, 30_000);
});

describe("追加した語句の例文", () => {
  it("活用した形も見つけて **…** で囲む。無ければ null", () => {
    expect(markPhrase("He came up with a plan.", "come up with")).toBe("He **came up with** a plan.");
    expect(markPhrase("She follows up on every order.", "follow up on")).toBe("She **follows up on** every order.");
    expect(markPhrase("Put it **off** today.", "put off")).toBe("Put it **off** today.");
    expect(markPhrase("", "put off")).toBe("");
    expect(markPhrase("Nothing here.", "put off")).toBeNull();
  });
});
