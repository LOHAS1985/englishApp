// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";

// 記録の送信待ち列には触らず、出題と採点だけを確かめる
vi.mock("./outbox", () => ({
  enqueueAnswer: vi.fn(),
  historyRows: () => [],
  refreshHistory: vi.fn(),
}));

import { enqueueAnswer } from "./outbox";
import { countSetTypes, findChoiceQuestion, gradeChoiceQuestion, gradeQuestionSet, pickChoiceQuestion, pickQuestionSet } from "./localQuestions";
import { resetSeen } from "../shared/sessionSeen";

const READING_TYPES = ["toeic-part6", "toeic-part7", "eiken-cloze", "eiken-long"];
const LISTENING_TYPES = ["toeic-part1", "toeic-part2", "toeic-part3", "toeic-part4", "eiken-part1", "eiken-part2", "eiken-part3"];

describe("セット問題の形式別の問題集", () => {
  beforeEach(() => vi.mocked(enqueueAnswer).mockClear());

  it("形式を指定すると、その形式の問題だけが出る", async () => {
    for (const type of READING_TYPES) {
      expect((await pickQuestionSet("reading", type)).type).toBe(type);
    }
    for (const type of LISTENING_TYPES) {
      expect((await pickQuestionSet("listening", type)).type).toBe(type);
    }
  });

  it("登録のない形式は、分かるエラーにする", async () => {
    await expect(pickQuestionSet("reading", "no-such-type")).rejects.toThrow("まだ登録されていません");
  });

  it("形式ごとの問題数は index.json から数える(全形式のファイルを読まない)", async () => {
    const reading = await countSetTypes("reading");
    expect(Object.keys(reading).sort()).toEqual([...READING_TYPES].sort());
    expect(Object.values(reading).every((n) => n > 0)).toBe(true);
    const listening = await countSetTypes("listening");
    expect(Object.keys(listening).sort()).toEqual([...LISTENING_TYPES].sort());
  });

  it("出題していないセットでも、ID だけで採点できる(index.json で形式を引く)", async () => {
    // モジュールを読み込み直し、出題した形式の記憶が無い状態(画面を開き直した後など)にする
    vi.resetModules();
    const fresh = await import("./localQuestions");
    const index = (await import("../generated/questions/index.json")).default as Record<string, Record<string, string>>;
    const [id] = Object.entries(index.reading).find(([, type]) => type === "toeic-part6")!;
    const graded = await fresh.gradeQuestionSet("reading", id, ["A", "A", "A", "A"]);
    expect(graded.total).toBeGreaterThan(0);
  });

  it("存在しない ID は、再出題を促すエラーにする", async () => {
    await expect(gradeQuestionSet("reading", "no-such-id", ["A"])).rejects.toThrow("再度出題してください");
  });
});

describe("出題分と答え側のファイルの分割", () => {
  it("出題分には答え・解説・和訳を含めず、答え側と ID・設問数がそろっている", async () => {
    const q = (await import("../generated/questions/grammar.json")).default as { id: string }[];
    const a = (await import("../generated/questions/answers/grammar.json")).default as { id: string; answer: string }[];
    expect(Object.keys(q[0]).sort()).toEqual(["choices", "difficulty", "id", "point", "sentence"]);
    expect(a.map((x) => x.id)).toEqual(q.map((x) => x.id));

    const sets = (await import("../generated/questions/reading/toeic-part6.json")).default as { id: string; questions: object[] }[];
    const setAnswers = (await import("../generated/questions/answers/reading/toeic-part6.json")).default as {
      id: string;
      questions: object[];
    }[];
    expect(Object.keys(sets[0].questions[0]).sort()).toEqual(["choices", "question"]);
    expect(setAnswers.map((x) => [x.id, x.questions.length])).toEqual(sets.map((x) => [x.id, x.questions.length]));
  });

  it("出題のあと、答え側が読み込まれて採点・解説が返る", async () => {
    const q = await pickChoiceQuestion("grammar");
    expect(q).not.toHaveProperty("answer");
    const graded = await gradeChoiceQuestion("grammar", q.id, "A");
    expect(graded?.correctChoice).toMatch(/^[A-D]$/);
    expect(graded?.explanation.length).toBeGreaterThan(0);
  });
});

describe("ホームに戻るまで、出した問題を出し直さない", () => {
  beforeEach(() => resetSeen());

  it("形式の問題をすべて出すまで、同じセットは出ない。出し切ったら知らせる", async () => {
    const total = (await countSetTypes("listening"))["eiken-part2"]!;
    const ids = new Set<string>();
    for (let i = 0; i < total; i++) {
      const set = await pickQuestionSet("listening", "eiken-part2");
      expect(ids.has(set.id), `同じセットがまた出た: ${set.id}`).toBe(false);
      ids.add(set.id);
    }
    await expect(pickQuestionSet("listening", "eiken-part2")).rejects.toThrow("ホームに戻る");
  });

  it("ホームに戻ったら(resetSeen)、また出せる", async () => {
    const first = await pickChoiceQuestion("grammar");
    resetSeen();
    // 出し切っていなければエラーにならない(同じ問題が出てもよい)
    expect((await pickChoiceQuestion("grammar")).id).toBeTruthy();
    expect(first.id).toBeTruthy();
  });

  it("続けて50問出しても、同じ問題は出ない", async () => {
    const ids = new Set<string>();
    for (let i = 0; i < 50; i++) {
      const q = await pickChoiceQuestion("vocab");
      expect(ids.has(q.id)).toBe(false);
      ids.add(q.id);
    }
  });

  it("通常の語彙の練習にはイディオムの問題を出さず、topic=idiom のときだけ出す", async () => {
    for (let i = 0; i < 30; i++) {
      expect((await pickChoiceQuestion("vocab")).point ?? "").not.toMatch(/^イディオム/);
    }
    resetSeen();
    try {
      for (let i = 0; i < 5; i++) {
        expect((await pickChoiceQuestion("vocab", null, undefined, "idiom")).point).toMatch(/^イディオム/);
      }
    } catch (e) {
      // イディオムの問題がまだ同梱されていない間は、出題できない旨のエラーになる
      expect((e as Error).message).toContain("まだ登録されていません");
    }
  });
});

describe("語彙の問題集は、通常の語彙とイディオムの4択を別のファイルから読む", () => {
  beforeEach(() => {
    resetSeen();
    vi.mocked(enqueueAnswer).mockClear();
  });

  it("イディオムの4択を出したあと、その問題を採点でき、間違えた問題の一覧からも引ける", async () => {
    const q = await pickChoiceQuestion("vocab", null, undefined, "idiom");
    expect(q.point).toMatch(/^イディオム/);
    const found = await findChoiceQuestion("vocab", q.id);
    expect(found?.answer).toMatch(/^[A-D]$/);
    const graded = await gradeChoiceQuestion("vocab", q.id, found!.answer);
    expect(graded?.correct).toBe(true);
    expect(enqueueAnswer).toHaveBeenCalledTimes(1);
  });

  it("通常の語彙の問題も、同じ関数で引ける。存在しない ID は null", async () => {
    const q = await pickChoiceQuestion("vocab");
    expect((await findChoiceQuestion("vocab", q.id))?.id).toBe(q.id);
    expect(await findChoiceQuestion("vocab", "v-none")).toBeUndefined();
    expect(await gradeChoiceQuestion("vocab", "v-none", "A")).toBeNull();
  });
});
