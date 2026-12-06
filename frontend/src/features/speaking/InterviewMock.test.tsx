// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fetchSpeakingSet, scoreSpeakingAnswer, type SpeakingScoreResult } from "../../api/client";
import InterviewMock from "./InterviewMock";

vi.mock("../../shared/components/Header", () => ({ default: () => null }));
vi.mock("../../api/client", () => ({ fetchSpeakingSet: vi.fn(), scoreSpeakingAnswer: vi.fn() }));
// 録音機は、押すと決まった文字起こしと秒数を渡す代わりの部品にする
vi.mock("./Recorder", () => ({
  default: ({ onTranscript, onStop, maxSeconds }: { onTranscript?: (t: string) => void; onStop?: (s: number) => void; maxSeconds: number }) => (
    <button
      onClick={() => {
        onTranscript?.(`answer within ${maxSeconds}`);
        onStop?.(maxSeconds - 10);
      }}
    >
      録音する(上限 {maxSeconds}秒)
    </button>
  ),
}));

const SET = {
  id: "s0001",
  title: "A Day at the Park",
  instruction: "Tell the story.",
  firstSentence: "One sunny morning, a family went to the park.",
  scenes: ["scene one", "scene two", "scene three", "scene four"],
  narrationSample: "...",
  questions: [
    { no: 2, question: "Question about the story?", sampleAnswer: "" },
    { no: 3, question: "Question about you?", sampleAnswer: "" },
    { no: 4, question: "Question about society?", sampleAnswer: "" },
  ],
};

const scored = (official: number, max: number, attitude = 2): SpeakingScoreResult => {
  const c = { score: 3, feedback: "良い" };
  return {
    content: c,
    structure: c,
    vocabulary: c,
    grammar: c,
    betterAnswer: "better",
    total: 12,
    official: { score: official, max, feedback: "配点の講評" },
    attitude: { score: attitude, feedback: "" },
  };
};

const speak = vi.fn();

beforeEach(() => {
  vi.mocked(fetchSpeakingSet).mockReset().mockResolvedValue(SET);
  vi.mocked(scoreSpeakingAnswer).mockReset();
  speak.mockReset();
  vi.stubGlobal("speechSynthesis", { speak, cancel: vi.fn() });
  vi.stubGlobal("SpeechSynthesisUtterance", function (this: { text: string }, text: string) {
    this.text = text;
  });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const renderMock = () =>
  render(
    <MemoryRouter>
      <InterviewMock />
    </MemoryRouter>,
  );

async function goToNarration() {
  renderMock();
  await userEvent.click(screen.getByRole("button", { name: "模試を始める" }));
  await screen.findByText("A Day at the Park");
  await userEvent.click(screen.getByRole("button", { name: "準備を終えて、ナレーションへ" }));
}

describe("英検二次の通し模試", () => {
  it("準備(カードだけ)→ ナレーション(書き出しが出る)の順に進む", async () => {
    renderMock();
    await userEvent.click(screen.getByRole("button", { name: "模試を始める" }));

    expect(await screen.findByText("scene one")).toBeTruthy();
    expect(screen.getByRole("timer").textContent).toContain("60");
    expect(screen.queryByText(/One sunny morning/)).toBeNull();

    await userEvent.click(screen.getByRole("button", { name: "準備を終えて、ナレーションへ" }));
    expect(screen.getByText(/One sunny morning/)).toBeTruthy();
    expect(screen.getByRole("button", { name: /録音する\(上限 120秒\)/ })).toBeTruthy();
  });

  it("質疑応答に進むと、質問を読み上げ、質問文は初めは隠す(上限は1問60秒)", async () => {
    await goToNarration();
    await userEvent.click(screen.getByRole("button", { name: "次へ" }));

    expect(screen.getByText("質疑応答 No.1", { exact: false })).toBeTruthy();
    expect(speak).toHaveBeenCalledTimes(1);
    expect(screen.queryByText("Question about the story?")).toBeNull();
    expect(screen.getByRole("button", { name: /録音する\(上限 60秒\)/ })).toBeTruthy();

    await userEvent.click(screen.getByRole("button", { name: "質問文を見る" }));
    expect(screen.getByText("Question about the story?")).toBeTruthy();
  });

  it("最後まで答えると、まとめて採点し、配点の合計を出す(途中では採点しない)", async () => {
    vi.mocked(scoreSpeakingAnswer)
      .mockResolvedValueOnce(scored(12, 15, 3))
      .mockResolvedValueOnce(scored(4, 5))
      .mockResolvedValueOnce(scored(3, 5))
      .mockResolvedValueOnce(scored(5, 5, 3));
    await goToNarration();

    for (let i = 0; i < 4; i++) {
      await userEvent.click(screen.getByRole("button", { name: /録音する/ }));
      expect(scoreSpeakingAnswer).not.toHaveBeenCalled();
      await userEvent.click(screen.getByRole("button", { name: i < 3 ? "次へ" : "終わって、採点する" }));
    }

    const total = await screen.findByLabelText("模試の合計");
    // 12+4+3+5 + アティチュード(3,2,2,3 の平均 2.5 → 3) = 27 / 33
    expect(total.textContent).toContain("27");
    expect(total.textContent).toContain("33");
    expect(total.textContent).toContain("合格ラインの目安(60%)を超えています");
    expect(scoreSpeakingAnswer).toHaveBeenCalledTimes(4);
    expect(vi.mocked(scoreSpeakingAnswer).mock.calls.map((c) => c[1])).toEqual([1, 2, 3, 4]);
    expect(vi.mocked(scoreSpeakingAnswer).mock.calls[0]?.slice(0, 4)).toEqual(["s0001", 1, "answer within 120", 110]);
  });

  it("空のパートは採点に送らず、未回答(0点)にする。採点に失敗したパートは取り直せる", async () => {
    vi.mocked(scoreSpeakingAnswer)
      .mockRejectedValueOnce(new Error("採点に失敗しました"))
      .mockResolvedValueOnce(scored(12, 15, 3));
    await goToNarration();
    await userEvent.click(screen.getByRole("button", { name: /録音する/ }));
    await userEvent.click(screen.getByRole("button", { name: "次へ" }));
    await userEvent.click(screen.getByRole("button", { name: "次へ" }));
    await userEvent.click(screen.getByRole("button", { name: "次へ" }));
    await userEvent.click(screen.getByRole("button", { name: "終わって、採点する" }));

    await screen.findByLabelText("模試の合計");
    expect(scoreSpeakingAnswer).toHaveBeenCalledTimes(1);
    expect(screen.getByText(/採点に失敗しました/)).toBeTruthy();
    expect(screen.getAllByText(/未回答 0 \/ 5/)).toHaveLength(3);

    await userEvent.click(screen.getByRole("button", { name: "採点できなかったパートをもう一度採点する" }));
    await waitFor(() => expect(scoreSpeakingAnswer).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(screen.queryByText(/採点に失敗しました/)).toBeNull());
    expect(screen.getByLabelText("模試の合計").textContent).toContain("15");
  });

  it("問題の取得に失敗したら、その旨を出して始める画面に残る", async () => {
    vi.mocked(fetchSpeakingSet).mockRejectedValue(new Error("通信できませんでした"));
    renderMock();
    await userEvent.click(screen.getByRole("button", { name: "模試を始める" }));
    expect(await screen.findByText(/通信できませんでした/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "模試を始める" })).toBeTruthy();
  });
});
