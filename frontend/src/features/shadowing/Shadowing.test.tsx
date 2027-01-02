// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as api from "../../api/client";
import type { DictationSet } from "../../api/client";
import { resetSeen } from "../../shared/sessionSeen";
import Shadowing from "./Shadowing";

const play = vi.fn();
const recorded = vi.hoisted(() => ({ spoken: "" }));

vi.mock("../../shared/components/Header", () => ({ default: () => null }));
vi.mock("../dictation/useSegmentAudio", () => ({ useSegmentAudio: () => ({ play, stop: vi.fn() }) }));
vi.mock("../speaking/speechRecognition", () => ({ getRecognitionConstructor: () => function Recognition() {} }));
vi.mock("../speaking/audioWav", () => ({ recordingToWavBase64: vi.fn().mockResolvedValue("V0FW") }));
// 録音機は、ボタンを押すと「録音して文字起こしが出来た」状態をつくる
vi.mock("../speaking/Recorder", () => ({
  default: ({ onTranscript, onRecorded }: { onTranscript?: (t: string) => void; onRecorded?: (b: Blob | null) => void }) => (
    <button
      onClick={() => {
        onTranscript?.(recorded.spoken);
        onRecorded?.(new Blob(["x"]));
      }}
    >
      録音をシミュレート
    </button>
  ),
}));
vi.mock("../../api/client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../api/client")>()),
  loadDictationSets: vi.fn(),
  recordShadowing: vi.fn(),
  fetchShadowingFeedback: vi.fn(),
}));

const set: DictationSet = {
  setId: "l0001",
  type: "toeic-part3",
  difficulty: 3,
  title: "会議室の予約",
  sentences: [
    { text: "Hi, Daniel.", start: 0, end: 1.25 },
    { text: "They have their quarterly review then.", start: 10.22, end: 12.3 },
  ],
};

beforeEach(() => {
  resetSeen();
  play.mockReset();
  recorded.spoken = "";
  vi.mocked(api.loadDictationSets).mockResolvedValue([set]);
  vi.mocked(api.recordShadowing).mockReset();
  vi.mocked(api.fetchShadowingFeedback).mockReset();
});
afterEach(cleanup);

function renderPage() {
  return render(
    <MemoryRouter>
      <Shadowing />
    </MemoryRouter>,
  );
}

async function start() {
  renderPage();
  await userEvent.click(await screen.findByRole("button", { name: "TOEIC Part 3・4で始める" }));
}

describe("シャドーイング", () => {
  it("始めると1文を再生し、英文を見せる", async () => {
    await start();
    expect(screen.getByText("Hi, Daniel.")).toBeTruthy();
    expect(play).toHaveBeenCalledTimes(1);
    expect(play.mock.calls[0].slice(1, 4)).toEqual([0, 1.25, 1]);
  });

  it("録音したあと結果を見ると、言えた語を判定して記録し、言えなかった語を示す", async () => {
    await start();
    recorded.spoken = "hi";
    await userEvent.click(screen.getByRole("button", { name: "録音をシミュレート" }));
    await userEvent.click(screen.getByRole("button", { name: "結果を見る" }));

    expect(screen.getByRole("status").textContent).toContain("2 語のうち 1 語を言えました");
    expect(api.recordShadowing).toHaveBeenCalledWith("l0001", 0, "hi", 1, expect.any(Number), expect.any(Boolean));
    // 言えなかった語(Daniel)が赤く出る
    expect(screen.getByText("Daniel").className).toContain("c0392b");
    expect(screen.getByRole("button", { name: "次の文" })).toBeTruthy();
  });

  it("文字起こしが出なかったときは結果を見られず、録り直しかAIを案内する", async () => {
    await start();
    recorded.spoken = "";
    await userEvent.click(screen.getByRole("button", { name: "録音をシミュレート" }));
    expect((screen.getByRole("button", { name: "結果を見る" }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText(/音声を認識できていません/)).toBeTruthy();
    expect(api.recordShadowing).not.toHaveBeenCalled();
  });

  it("AI に聞いてもらうと、録音を送って目安と聞き取りにくかった語を出す", async () => {
    vi.mocked(api.fetchShadowingFeedback).mockResolvedValue({
      score: 3,
      unclearWords: ["Daniel"],
      feedback: "「Daniel」の語尾が弱いです。",
      tip: "語尾まで声を出す。",
    });
    await start();
    recorded.spoken = "hi daniel";
    await userEvent.click(screen.getByRole("button", { name: "録音をシミュレート" }));
    await userEvent.click(screen.getByRole("button", { name: "AI に発音を聞いてもらう" }));

    expect(await screen.findByText(/AI の目安: 3 \/ 4/)).toBeTruthy();
    expect(api.fetchShadowingFeedback).toHaveBeenCalledWith("l0001", 0, "V0FW");
    expect(screen.getByText("Daniel")).toBeTruthy();
    expect(screen.getByText(/語尾まで声を出す/)).toBeTruthy();
  });

  it("AI が失敗したら、理由を出して練習は続けられる", async () => {
    vi.mocked(api.fetchShadowingFeedback).mockRejectedValue(new Error("AI が混み合っています"));
    await start();
    recorded.spoken = "hi daniel";
    await userEvent.click(screen.getByRole("button", { name: "録音をシミュレート" }));
    await userEvent.click(screen.getByRole("button", { name: "AI に発音を聞いてもらう" }));

    expect((await screen.findByRole("alert")).textContent).toContain("AI が混み合っています");
    expect(screen.getByRole("button", { name: "結果を見る" })).toBeTruthy();
  });

  it("飛ばすと記録せずに次の文へ進む", async () => {
    await start();
    await userEvent.click(screen.getByRole("button", { name: "この文は飛ばす" }));
    expect(screen.getByText("They have their quarterly review then.")).toBeTruthy();
    expect(api.recordShadowing).not.toHaveBeenCalled();
    expect(play).toHaveBeenCalledTimes(2);
  });
});
