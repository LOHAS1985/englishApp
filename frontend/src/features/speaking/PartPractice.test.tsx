// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SpeakingScoreResult } from "../../api/client";

// 録音そのもの(マイク・音声認識)は Recorder のテストの範囲。ここでは、Recorder から受け取る値の扱いと採点を見る
type RecorderProps = {
  onTranscript?: (text: string) => void;
  onStop?: (seconds: number) => void;
  onRecorded?: (audio: Blob | null) => void;
};
let recorder: RecorderProps = {};
vi.mock("./Recorder", () => ({
  default: (props: RecorderProps) => {
    recorder = props;
    return <div>録音機</div>;
  },
}));
const recordingToWavBase64 = vi.hoisted(() => vi.fn());
vi.mock("./audioWav", () => ({ recordingToWavBase64 }));
const getRecognitionConstructor = vi.hoisted(() => vi.fn());
vi.mock("./speechRecognition", () => ({ getRecognitionConstructor }));
const scoreSpeakingAnswer = vi.hoisted(() => vi.fn());
vi.mock("../../api/client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../api/client")>()),
  scoreSpeakingAnswer,
}));

import PartPractice from "./PartPractice";

const criterion = (score: number, feedback: string) => ({ score, feedback });

const RESULT: SpeakingScoreResult = {
  content: criterion(3, "内容の評価"),
  structure: criterion(2, "構成の評価"),
  vocabulary: criterion(4, "語彙の評価"),
  grammar: criterion(3, "文法の評価"),
  total: 12,
  betterAnswer: "A better answer.",
};

beforeEach(() => {
  recorder = {};
  recordingToWavBase64.mockReset();
  scoreSpeakingAnswer.mockReset();
  getRecognitionConstructor.mockReset().mockReturnValue(function Recognition() {});
});
afterEach(cleanup);

const button = () => screen.getByRole("button", { name: /AI に採点してもらう|採点中/ });
const box = () => screen.getByRole("textbox");

describe("スピーキングの1パート(PartPractice)", () => {
  it("文字起こしが空の間は、採点できない", () => {
    render(<PartPractice setId="s1" part={1} maxSeconds={120} />);
    expect((button() as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(box(), { target: { value: "   " } });
    expect((button() as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(box(), { target: { value: "My answer." } });
    expect((button() as HTMLButtonElement).disabled).toBe(false);
  });

  it("音声認識に対応していないブラウザでは、入力を促す案内を出す", () => {
    getRecognitionConstructor.mockReturnValue(null);
    render(<PartPractice setId="s1" part={1} maxSeconds={120} />);
    expect(box().getAttribute("placeholder")).toContain("音声認識に対応していない");
  });

  it("録音の文字起こしが入り、直した文字起こしと録音(WAV)・秒数を付けて採点し、結果と合計を出す", async () => {
    recordingToWavBase64.mockResolvedValue("WAVDATA");
    scoreSpeakingAnswer.mockResolvedValue({
      ...RESULT,
      pronunciation: criterion(3, "発音の評価"),
      official: { score: 11, max: 15, feedback: "配点の評価" },
      attitude: criterion(2, "態度の評価"),
    });
    const onScored = vi.fn();
    render(<PartPractice setId="s1" part={2} maxSeconds={60} onScored={onScored} />);

    act(() => {
      recorder.onTranscript?.("I think so");
      recorder.onStop?.(42);
      recorder.onRecorded?.(new Blob(["x"]));
    });
    expect((box() as HTMLTextAreaElement).value).toBe("I think so");
    // 利用者が文字起こしを直せる
    fireEvent.change(box(), { target: { value: "I think so, because it is useful." } });
    fireEvent.click(button());

    await screen.findByText("内容の評価");
    expect(scoreSpeakingAnswer).toHaveBeenCalledWith("s1", 2, "I think so, because it is useful.", 42, "WAVDATA");
    expect(onScored).toHaveBeenCalledTimes(1);
    expect(screen.getByText("12")).toBeTruthy();
    expect(screen.getByText("構成の評価")).toBeTruthy();
    expect(screen.getByText("11 / 15")).toBeTruthy();
    expect(screen.getByText("配点の評価")).toBeTruthy();
    expect(screen.getByText("2 / 3")).toBeTruthy();
    expect(screen.getByText("発音の評価")).toBeTruthy();
    expect(screen.getByText("A better answer.")).toBeTruthy();
    // 録音を送れたので、「録音を送れなかった」案内は出さない
    expect(screen.queryByText(/今回は録音を送れなかった/)).toBeNull();
  });

  it("録音をWAVに変えられなくても、文字起こしだけで採点を続け、発音の目安が無い理由を出す", async () => {
    recordingToWavBase64.mockRejectedValue(new Error("decode failed"));
    scoreSpeakingAnswer.mockResolvedValue(RESULT);
    render(<PartPractice setId="s1" part={1} maxSeconds={120} />);

    act(() => {
      recorder.onTranscript?.("Hello");
      recorder.onRecorded?.(new Blob(["x"]));
    });
    fireEvent.click(button());

    await screen.findByText("内容の評価");
    expect(scoreSpeakingAnswer).toHaveBeenCalledWith("s1", 1, "Hello", undefined, undefined);
    expect(screen.getByText(/今回は録音を送れなかった/)).toBeTruthy();
  });

  it("録音が無いまま入力だけで採点したときも、録音を送れなかった案内を出す", async () => {
    scoreSpeakingAnswer.mockResolvedValue(RESULT);
    render(<PartPractice setId="s1" part={1} maxSeconds={120} />);
    fireEvent.change(box(), { target: { value: "Typed answer" } });
    fireEvent.click(button());

    await screen.findByText("内容の評価");
    expect(recordingToWavBase64).not.toHaveBeenCalled();
    expect(scoreSpeakingAnswer).toHaveBeenCalledWith("s1", 1, "Typed answer", undefined, undefined);
    expect(screen.getByText(/今回は録音を送れなかった/)).toBeTruthy();
  });

  it("採点に失敗したら理由を出し、結果は出さない。直して採点し直せる", async () => {
    scoreSpeakingAnswer.mockRejectedValueOnce(new Error("採点の上限に達しました"));
    scoreSpeakingAnswer.mockResolvedValueOnce(RESULT);
    render(<PartPractice setId="s1" part={1} maxSeconds={120} />);
    fireEvent.change(box(), { target: { value: "Answer" } });

    fireEvent.click(button());
    expect(await screen.findByText("採点の上限に達しました")).toBeTruthy();
    expect(screen.queryByText("構成の評価")).toBeNull();

    fireEvent.click(button());
    await screen.findByText("構成の評価");
    expect(screen.queryByText("採点の上限に達しました")).toBeNull();
  });

  it("採点中はボタンを押せず、新しく録音(文字起こし)すると前の結果を消す", async () => {
    let resolve!: (r: SpeakingScoreResult) => void;
    scoreSpeakingAnswer.mockReturnValue(new Promise<SpeakingScoreResult>((r) => (resolve = r)));
    render(<PartPractice setId="s1" part={1} maxSeconds={120} />);
    fireEvent.change(box(), { target: { value: "Answer" } });
    fireEvent.click(button());

    await waitFor(() => expect(screen.getByRole("button", { name: "採点中…" })).toBeTruthy());
    expect((button() as HTMLButtonElement).disabled).toBe(true);
    await act(async () => resolve(RESULT));
    await screen.findByText("内容の評価");

    act(() => recorder.onTranscript?.("A new answer"));
    expect(screen.queryByText("内容の評価")).toBeNull();
    expect((box() as HTMLTextAreaElement).value).toBe("A new answer");
  });

  it("下書きの文字起こしを最初に入れ、書き換えのたびに通知する", () => {
    const onTranscriptChange = vi.fn();
    render(<PartPractice setId="s1" part={1} maxSeconds={120} initialTranscript="Draft" onTranscriptChange={onTranscriptChange} />);
    expect((box() as HTMLTextAreaElement).value).toBe("Draft");
    fireEvent.change(box(), { target: { value: "Draft 2" } });
    expect(onTranscriptChange).toHaveBeenLastCalledWith("Draft 2");
  });
});
