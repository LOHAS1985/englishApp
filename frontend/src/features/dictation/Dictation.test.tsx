// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as api from "../../api/client";
import type { DictationSet } from "../../api/client";
import { resetSeen } from "../../shared/sessionSeen";
import Dictation from "./Dictation";

const play = vi.fn();
vi.mock("../../shared/components/Header", () => ({ default: () => null }));
vi.mock("./useSegmentAudio", () => ({ useSegmentAudio: () => ({ play, stop: vi.fn() }) }));
vi.mock("../../api/client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../api/client")>()),
  loadDictationSets: vi.fn(),
  recordDictation: vi.fn(),
  fetchDictationHistory: vi.fn(),
}));

const set: DictationSet = {
  setId: "l0001",
  type: "toeic-part3",
  difficulty: 3,
  title: "会議室の予約",
  sentences: [
    { text: "Hi, Daniel.", start: 0, end: 1.25, ja: "こんにちは、ダニエル。" },
    { text: "They have their quarterly review then.", start: 10.22, end: 12.3, ja: "その時間に四半期の報告会があります。" },
  ],
  names: ["daniel"],
};

beforeEach(() => {
  resetSeen();
  play.mockReset();
  vi.mocked(api.loadDictationSets).mockResolvedValue([set]);
  vi.mocked(api.recordDictation).mockReset();
  vi.mocked(api.fetchDictationHistory).mockResolvedValue([
    {
      setId: "l0002", sentenceIndex: 0, expected: "I can't go.", typed: "I go", correctWords: 2, totalWords: 3,
      plays: 1, answeredAt: "2026-12-13T10:00:00",
    },
  ]);
});
afterEach(cleanup);

const renderPage = () =>
  render(
    <MemoryRouter>
      <Dictation />
    </MemoryRouter>,
  );

describe("Dictation", () => {
  it("1文ずつ区間を再生し、書き取った文を採点して記録する", async () => {
    const user = userEvent.setup();
    renderPage();
    // 始める前に、最近聞き取れなかった語を出す
    expect(await screen.findByText("can't")).toBeTruthy();

    await user.click(screen.getByRole("button", { name: "TOEIC Part 3・4で始める" }));
    expect(play).toHaveBeenLastCalledWith(expect.stringContaining("l0001.mp3"), 0, 1.25, 1, "Hi, Daniel.");
    expect(screen.getByText(/1 \/ 2 文目/)).toBeTruthy();

    // 採点しない語(名前の Daniel)は、回答欄に最初から入っている。それだけでは答え合わせできない
    const input = screen.getByLabelText<HTMLTextAreaElement>("聞こえた英文");
    expect(input.value).toBe("Daniel ");
    expect((screen.getByRole("button", { name: "答え合わせ" }) as HTMLButtonElement).disabled).toBe(true);
    await user.type(input, "hi{Enter}");
    expect(screen.getByText("✓ 全部書き取れました")).toBeTruthy();
    expect(api.recordDictation).toHaveBeenCalledWith("l0001", 0, "Daniel hi", 1, expect.any(Number));
    // 英文と、あなたの答えの両方に出る(どちらも採点しない語として灰色)
    expect(screen.getAllByText("Daniel")).toHaveLength(2);
    // 答え合わせのあとに、その文の日本語訳を出す(答える前は出さない)
    expect(screen.getByText("こんにちは、ダニエル。")).toBeTruthy();
    expect(screen.queryByText("その時間に四半期の報告会があります。")).toBeNull();

    await user.click(screen.getByRole("button", { name: "次の文" }));
    expect(play).toHaveBeenLastCalledWith(expect.any(String), 10.22, 12.3, 1, set.sentences[1].text);

    // ゆっくり再生と、聞き直しの回数
    await user.click(screen.getByLabelText("ゆっくり(0.75倍)"));
    await user.click(screen.getByRole("button", { name: "▶ もう一度聞く" }));
    expect(play).toHaveBeenLastCalledWith(expect.any(String), 10.22, 12.3, 0.75, set.sentences[1].text);
    expect(screen.getByText("再生 2 回")).toBeTruthy();

    // 採点しない語が無い文は、回答欄が空から始まる
    expect(screen.getByLabelText<HTMLTextAreaElement>("聞こえた英文").value).toBe("");
    await user.type(screen.getByLabelText("聞こえた英文"), "they have the quarter review then");
    await user.click(screen.getByRole("button", { name: "答え合わせ" }));
    expect(screen.getByText("6 語のうち 4 語を書き取れました")).toBeTruthy();
    expect(screen.getByText("このセットは 2 文中 1 文を全部書き取れました(語の正答率 71%)。")).toBeTruthy();
    expect(api.recordDictation).toHaveBeenLastCalledWith("l0001", 1, "they have the quarter review then", 2, expect.any(Number));

    // セットを出し切ったら、ホームに戻るまで出さない
    await user.click(screen.getByRole("button", { name: "次のセット" }));
    expect(screen.getByText(/すべて出しました/)).toBeTruthy();
  });

  it("入力欄で Tab を押すと、もう一度聞く(フォーカスは動かさない)。Shift+Tab と答え合わせ後は動かさない", async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(await screen.findByRole("button", { name: "TOEIC Part 3・4で始める" }));
    const input = screen.getByLabelText("聞こえた英文");
    expect(screen.getByText("再生 1 回")).toBeTruthy();

    await user.click(input);
    await user.keyboard("{Tab}");
    expect(screen.getByText("再生 2 回")).toBeTruthy();
    expect(document.activeElement).toBe(input);

    await user.keyboard("{Shift>}{Tab}{/Shift}");
    expect(screen.getByText("再生 2 回")).toBeTruthy();
  });

  it("入力欄は改行できる。Shift+Enter は改行、Enter は答え合わせで、改行は語の区切りになる", async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(await screen.findByRole("button", { name: "TOEIC Part 3・4で始める" }));
    const input = screen.getByLabelText<HTMLTextAreaElement>("聞こえた英文");
    expect(input.tagName).toBe("TEXTAREA");

    await user.type(input, "one{Shift>}{Enter}{/Shift}hi");
    expect(input.value).toBe("Daniel one\nhi");
    expect(api.recordDictation).not.toHaveBeenCalled();

    await user.keyboard("{Enter}");
    expect(api.recordDictation).toHaveBeenCalledWith("l0001", 0, "Daniel one\nhi", 1, expect.any(Number));
    expect(screen.getByText("✓ 全部書き取れました")).toBeTruthy();
  });

  it("日本語入力の変換を確定する Enter では、答え合わせをしない", async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(await screen.findByRole("button", { name: "TOEIC Part 3・4で始める" }));
    const input = screen.getByLabelText("聞こえた英文");
    await user.type(input, "hi");
    fireEvent.keyDown(input, { key: "Enter", isComposing: true });
    expect(api.recordDictation).not.toHaveBeenCalled();
  });

  it("名前は、聞き取れなかった語の一覧にも並べない", async () => {
    vi.mocked(api.fetchDictationHistory).mockResolvedValue([
      { setId: "l0001", sentenceIndex: 0, expected: "Hi, Daniel.", typed: "", correctWords: 0, totalWords: 1, plays: 1, answeredAt: "2026-12-13T10:00:00" },
    ]);
    renderPage();
    expect(await screen.findByText("hi")).toBeTruthy();
    expect(screen.queryByText("daniel")).toBeNull();
  });
});
