// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as api from "../../api/client";
import type { MockExamView, MockItem, MockResult } from "../../api/client";
import { clearMockSession } from "./mockSession";
import Mock from "./Mock";

vi.mock("../../shared/components/Header", () => ({ default: () => null }));
// 音声は再生しない(音声の読み込み・再生は ListeningPlayer 側の責務)
vi.mock("../listening/ListeningPlayer", () => ({ default: () => <div>音声プレーヤー</div> }));
vi.mock("../listening/audioPrepare", () => ({ warmUpListeningAudio: vi.fn() }));
vi.mock("../../api/client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../api/client")>()),
  startMockExam: vi.fn(),
  submitMockExam: vi.fn(),
}));

const item = (id: string, feature: MockItem["feature"], type: string, question: string, choices: string[]) => ({
  feature,
  id,
  type,
  title: null,
  passage: feature === "reading" ? "The shop opens at nine." : null,
  situation: null,
  graphic: null,
  questions: [{ question, choices }],
});

/** リスニング1セット → リーディング1問の、小さな TOEIC の模試 */
const exam: MockExamView = {
  exam: "toeic",
  sections: [
    { skill: "listening", minutes: 45, items: [item("l0001", "listening", "toeic-part3", "Where are they?", ["Office", "Station", "Airport", "Store"])] },
    { skill: "reading", minutes: 75, items: [item("g0001", "grammar", "toeic-part5", "The shop ------- at nine.", ["open", "opens", "opening", "opened"])] },
  ],
};

const section = (skill: "listening" | "reading", correct: number, total: number) => ({
  skill,
  correct,
  total,
  estimated: 300,
  target: 475,
  seconds: 60,
});

const result: MockResult = {
  id: 1,
  exam: "toeic",
  listening: section("listening", 1, 1),
  reading: section("reading", 1, 1),
  estimatedTotal: 600,
  targetTotal: 930,
  parts: [{ type: "toeic-part5", correct: 1, total: 1 }],
};

const open = () =>
  render(
    <MemoryRouter>
      <Mock kind="toeic" />
    </MemoryRouter>,
  );

beforeEach(() => {
  clearMockSession();
  vi.mocked(api.startMockExam).mockReset().mockResolvedValue(exam);
  vi.mocked(api.submitMockExam).mockReset().mockResolvedValue(result);
});
afterEach(() => {
  cleanup();
  clearMockSession();
});

describe("模試(TOEIC)", () => {
  it("開始前の画面から、模試を始められる", async () => {
    open();
    expect(screen.getByRole("heading", { name: /模試/ })).toBeTruthy();
    await userEvent.setup().click(screen.getByRole("button", { name: "模試を始める" }));
    expect(api.startMockExam).toHaveBeenCalledWith("toeic");
    expect(await screen.findByText("リスニング 1 / 1 セット")).toBeTruthy();
    expect(screen.getByText("音声プレーヤー")).toBeTruthy();
  });

  it("リスニング → リーディング → 提出の順に進み、答えと使った秒数を送って結果を出す", async () => {
    open();
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "模試を始める" }));

    // リスニング: 答えを選ぶと、未解答の数が減る。最後のセットを終えるとリーディングへ進む
    expect(await screen.findByText(/未解答 2 問/)).toBeTruthy();
    await user.click(screen.getByRole("button", { name: /\(B\)\s*Station/ }));
    expect(screen.getByText(/未解答 1 問/)).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "リスニングを終える" }));

    // リーディング: 本文と設問が出て、答えたら提出できる
    expect(await screen.findByText(/未解答 1 問/)).toBeTruthy();
    await user.click(screen.getByRole("button", { name: /\(B\)\s*opens/ }));
    await user.click(screen.getByRole("button", { name: "提出する" }));

    expect(await screen.findByRole("heading", { name: "模試の結果" })).toBeTruthy();
    const [sections, kind] = vi.mocked(api.submitMockExam).mock.calls[0];
    expect(kind).toBe("toeic");
    expect(sections.map((s) => s.skill)).toEqual(["listening", "reading"]);
    expect(sections[0].items[0]).toEqual({ feature: "listening", id: "l0001", answers: ["B"] });
    expect(sections[1].items[0]).toEqual({ feature: "grammar", id: "g0001", answers: ["B"] });
    expect(sections.every((s) => s.durationSeconds >= 0)).toBe(true);
  });

  it("採点に失敗しても答えは画面に残り、もう一度送れる", async () => {
    vi.mocked(api.submitMockExam).mockRejectedValueOnce(new Error("サーバーが応答しません")).mockResolvedValueOnce(result);
    open();
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "模試を始める" }));
    await user.click(await screen.findByRole("button", { name: "リスニングを終える" }));
    // 未解答があると確認が出る(ここでは続けて提出する)
    vi.spyOn(window, "confirm").mockReturnValue(true);
    await user.click(await screen.findByRole("button", { name: "提出する" }));

    expect(await screen.findByText("サーバーが応答しません")).toBeTruthy();
    expect(screen.getByText(/解答はこの画面に残っています/)).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "もう一度送る" }));
    expect(await screen.findByRole("heading", { name: "模試の結果" })).toBeTruthy();
    expect(api.submitMockExam).toHaveBeenCalledTimes(2);
  });

  it("開始に失敗したら、分かる文言を出して、開始前の画面に戻る", async () => {
    vi.mocked(api.startMockExam).mockRejectedValueOnce(new Error("問題を取得できませんでした"));
    open();
    await userEvent.setup().click(screen.getByRole("button", { name: "模試を始める" }));
    expect(await screen.findByText("問題を取得できませんでした")).toBeTruthy();
    expect(screen.getByRole("button", { name: "模試を始める" })).toBeTruthy();
  });
});
