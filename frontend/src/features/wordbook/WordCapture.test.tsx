// @vitest-environment jsdom
import { act, cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { registerReadingWord } from "../../api/client";
import DictionaryEntries from "../dictionary/DictionaryEntries";
import WordCapture from "./WordCapture";

vi.mock("../../api/client", () => ({
  registerReadingWord: vi.fn(),
  loadIdioms: vi.fn(async () => [{ id: "i001", phrase: "give up", meaningJa: "〜をあきらめる" }]),
}));
// 辞書の表示部品。語を選んだだけで描画されたら、辞書を引いたことになる
vi.mock("../dictionary/DictionaryEntries", () => ({ default: vi.fn(() => null) }));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const SENTENCE = "The committee will abandon the plan.";

/** 本文の中の語を選ぶ(ブラウザの選択と同じく、selectionchange を起こす) */
function select(word: string) {
  const text = screen.getByText(SENTENCE).firstChild as Text;
  const start = SENTENCE.indexOf(word);
  const range = document.createRange();
  range.setStart(text, start);
  range.setEnd(text, start + word.length);
  const selection = window.getSelection()!;
  selection.removeAllRanges();
  selection.addRange(range);
  act(() => {
    document.dispatchEvent(new Event("selectionchange"));
  });
}

describe("本文で語を選んだとき", () => {
  it("単語帳に追加するバーだけを出し、辞書は引かない", () => {
    render(
      <WordCapture>
        <p>{SENTENCE}</p>
      </WordCapture>,
    );

    select("abandon");

    expect(screen.getByText("単語帳に追加")).toBeTruthy();
    expect(screen.getByRole<HTMLInputElement>("textbox", { name: "単語" }).value).toBe("abandon");
    expect(DictionaryEntries).not.toHaveBeenCalled();
  });

  it("追加を押すと、選んだ語と、その語を含む文を登録する", async () => {
    vi.mocked(registerReadingWord).mockResolvedValue({ added: true, word: { word: "abandon" } } as never);
    const user = userEvent.setup();
    render(
      <WordCapture>
        <p>{SENTENCE}</p>
      </WordCapture>,
    );

    select("abandon");
    await user.click(screen.getByRole("button", { name: "追加" }));

    expect(registerReadingWord).toHaveBeenCalledWith("abandon", SENTENCE);
    expect(await screen.findByText("「abandon」を単語帳に追加しました")).toBeTruthy();
  });

  it("イディオムの一覧にある語句は「イディオムに追加」と出し、単語帳に入れない", async () => {
    const user = userEvent.setup();
    render(
      <WordCapture>
        <p>{SENTENCE}</p>
      </WordCapture>,
    );
    select("abandon");
    const box = screen.getByRole("textbox", { name: "単語" });
    await user.clear(box);
    await user.type(box, "gave up");

    expect(await screen.findByText("イディオムに追加")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "追加" }));
    expect(await screen.findByText("「give up」はすでにイディオムにあります")).toBeTruthy();
    expect(registerReadingWord).not.toHaveBeenCalled();
  });
});
