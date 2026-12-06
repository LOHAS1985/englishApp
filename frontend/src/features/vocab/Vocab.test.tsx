// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";

// 出題・採点の画面そのものは ChoiceQuiz のテストで確かめる。ここでは Vocab が渡す引数だけを見る
const choiceQuiz = vi.hoisted(() => vi.fn());
vi.mock("../../shared/components/ChoiceQuiz", () => ({
  default: (props: { fetchQuestion: (exclude?: string | null) => unknown; wordbookAdd?: boolean }) => {
    choiceQuiz(props);
    return <div>4択の画面</div>;
  },
}));
const fetchVocabQuestion = vi.hoisted(() => vi.fn());
vi.mock("../../api/client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../api/client")>()),
  fetchVocabQuestion,
  submitVocabAnswer: vi.fn(),
}));

import Vocab from "./Vocab";

afterEach(() => {
  cleanup();
  choiceQuiz.mockReset();
  fetchVocabQuestion.mockReset();
});

const open = (url: string) =>
  render(
    <MemoryRouter initialEntries={[url]}>
      <Vocab />
    </MemoryRouter>,
  );

describe("英検の語彙(Vocab)", () => {
  it("通常は、復習なし・難易度の指定なし・イディオムなしで出題し、単語帳に追加できる", () => {
    open("/vocab");
    expect(screen.getByText("4択の画面")).toBeTruthy();
    const props = choiceQuiz.mock.calls[0][0];
    props.fetchQuestion("v0001");
    expect(fetchVocabQuestion).toHaveBeenCalledWith("v0001", false, undefined, undefined);
    expect(props.wordbookAdd).toBe(true);
  });

  it("?review=1 は復習、?level= は難易度、?topic=idiom はイディオムの出題になる(単語帳には追加できない)", () => {
    open("/vocab?review=1&level=4&topic=idiom");
    const props = choiceQuiz.mock.calls[0][0];
    props.fetchQuestion(null);
    expect(fetchVocabQuestion).toHaveBeenCalledWith(null, true, 4, "idiom");
    expect(props.wordbookAdd).toBe(false);
  });

  it("topic に別の値が付いても、イディオムとしては扱わない", () => {
    open("/vocab?topic=other");
    choiceQuiz.mock.calls[0][0].fetchQuestion();
    expect(fetchVocabQuestion).toHaveBeenCalledWith(undefined, false, undefined, undefined);
  });
});
