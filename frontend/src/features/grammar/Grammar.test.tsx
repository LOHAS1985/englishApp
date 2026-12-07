// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";

// 出題・採点の画面そのものは ChoiceQuiz のテストで確かめる。ここでは Grammar が渡す引数だけを見る
const choiceQuiz = vi.hoisted(() => vi.fn());
vi.mock("../../shared/components/ChoiceQuiz", () => ({
  default: (props: { fetchQuestion: (exclude?: string | null) => unknown; bookLink?: boolean }) => {
    choiceQuiz(props);
    return <div>4択の画面</div>;
  },
}));
const fetchGrammarQuestion = vi.hoisted(() => vi.fn());
vi.mock("../../api/client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../api/client")>()),
  fetchGrammarQuestion,
  submitGrammarAnswer: vi.fn(),
}));

import Grammar from "./Grammar";

afterEach(() => {
  cleanup();
  choiceQuiz.mockReset();
  fetchGrammarQuestion.mockReset();
});

const open = (url: string) =>
  render(
    <MemoryRouter initialEntries={[url]}>
      <Grammar />
    </MemoryRouter>,
  );

describe("TOEIC Part 5(Grammar)", () => {
  it("通常は、復習なし・難易度の指定なしで出題し、解答後に文法の教科書へのリンクを出す", () => {
    open("/grammar");
    expect(screen.getByText("4択の画面")).toBeTruthy();
    const props = choiceQuiz.mock.calls[0][0];
    props.fetchQuestion("g0001");
    expect(fetchGrammarQuestion).toHaveBeenCalledWith("g0001", false, undefined);
    expect(props.bookLink).toBe(true);
  });

  it("?review=1 は復習、?level= は難易度の指定になる", () => {
    open("/grammar?review=1&level=5");
    choiceQuiz.mock.calls[0][0].fetchQuestion(null);
    expect(fetchGrammarQuestion).toHaveBeenCalledWith(null, true, 5);
  });

  it("?review に 1 以外の値が付いても、復習にはしない", () => {
    open("/grammar?review=true");
    choiceQuiz.mock.calls[0][0].fetchQuestion();
    expect(fetchGrammarQuestion).toHaveBeenCalledWith(undefined, false, undefined);
  });
});
