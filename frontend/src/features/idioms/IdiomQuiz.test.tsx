// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as api from "../../api/client";
import type { Idiom } from "../../api/client";
import { resetSeen } from "../../shared/sessionSeen";
import IdiomQuiz from "./IdiomQuiz";

vi.mock("../../shared/components/Header", () => ({ default: () => null }));
vi.mock("../../api/client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../api/client")>()),
  loadIdioms: vi.fn(),
  recordIdiomAnswer: vi.fn(),
}));

const idiom = (n: number, phrase: string, meaningJa: string): Idiom => ({
  id: `i00${n}`,
  phrase,
  meaningJa,
  example: `We ${phrase} today.`,
  exampleJa: `例文${n}`,
  category: "句動詞",
  level: "TOEIC",
});
const list = [idiom(1, "put up with", "〜を我慢する"), idiom(2, "call off", "〜を中止する"), idiom(3, "carry out", "〜を実行する"), idiom(4, "turn down", "〜を断る")];

beforeEach(() => {
  resetSeen();
  vi.mocked(api.loadIdioms).mockReset().mockResolvedValue(list);
  vi.mocked(api.recordIdiomAnswer).mockReset();
});
afterEach(cleanup);

const open = (type: string) =>
  render(
    <MemoryRouter initialEntries={[`/idioms/quiz?type=${type}`]}>
      <IdiomQuiz />
    </MemoryRouter>,
  );

describe("イディオムの4択", () => {
  it("英語の語句を出し、意味を選ぶと正誤と例文を出して記録する", async () => {
    open("choice");
    const user = userEvent.setup();
    const buttons = await screen.findAllByRole("button", { name: /^\([A-D]\)/ });
    expect(buttons).toHaveLength(4);
    await user.click(buttons[0]);
    expect(screen.getByRole("status")).toBeTruthy();
    expect(vi.mocked(api.recordIdiomAnswer)).toHaveBeenCalledTimes(1);
    const [recorded, kind, , correct] = vi.mocked(api.recordIdiomAnswer).mock.calls[0];
    expect(kind).toBe("choice");
    expect(list).toContain(recorded);
    expect(typeof correct).toBe("boolean");
    expect(screen.getByRole("button", { name: "次の問題" })).toBeTruthy();
  });
});

describe("イディオムの穴埋め", () => {
  it("意味とヒントを出し、正しい語句を入力すると正解になる。答えを見ると不正解として記録する", async () => {
    open("fill");
    const user = userEvent.setup();
    const input = await screen.findByRole("textbox", { name: "イディオムを入力" });
    expect(screen.getByText(/ヒント/)).toBeTruthy();
    // 出題されたイディオムを、意味から特定する
    const shownIdiom = list.find((i) => screen.queryByText(i.meaningJa))!;
    await user.type(input, shownIdiom.phrase.toUpperCase());
    await user.click(screen.getByRole("button", { name: "解答する" }));
    expect(screen.getByText("正解です")).toBeTruthy();
    expect(vi.mocked(api.recordIdiomAnswer)).toHaveBeenCalledWith(shownIdiom, "fill", shownIdiom.phrase.toUpperCase(), true, expect.any(Number));

    await user.click(screen.getByRole("button", { name: "次の問題" }));
    await screen.findByRole("textbox", { name: "イディオムを入力" });
    await user.click(screen.getByRole("button", { name: "答えを見る" }));
    expect(screen.getByText("答え")).toBeTruthy();
    expect(vi.mocked(api.recordIdiomAnswer).mock.calls[1][3]).toBe(false);
  });
});
