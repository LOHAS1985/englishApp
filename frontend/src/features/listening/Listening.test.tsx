// @vitest-environment jsdom
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  fetchPracticeSet,
  submitPracticeAnswers,
  type QuestionSetView,
  type SetAnswerResult,
} from "../../api/client";
import { warmUpListeningAudio } from "./audioPrepare";
import Listening from "./Listening";

vi.mock("../../shared/components/Header", () => ({ default: () => null }));
vi.mock("../../api/client", () => ({
  fetchPracticeSet: vi.fn(),
  submitPracticeAnswers: vi.fn(),
  registerReadingWord: vi.fn(),
}));
// 音声の再生そのものは ListeningPlayer のテストで見る。ここでは、どのセットのプレーヤーを出したかだけを見る
vi.mock("./ListeningPlayer", () => ({
  default: (props: { setId: string; autoPlay?: boolean; autoPlayDelayMs?: number; playDelayMs?: number }) => (
    <div
      data-testid="listening-player"
      data-auto={String(props.autoPlay)}
      data-delay={props.autoPlayDelayMs}
      data-press-delay={props.playDelayMs}
    >
      {props.setId}
    </div>
  ),
}));
vi.mock("./audioPrepare", () => ({ warmUpListeningAudio: vi.fn() }));

const listeningSet = (overrides: Partial<QuestionSetView> = {}): QuestionSetView => ({
  id: "l0001",
  type: "toeic-part3",
  title: "Booking a meeting room",
  passage: null,
  situation: null,
  graphic: null,
  image: null,
  questions: [{ question: "What does the man want?", choices: ["one", "two", "three", "four"] }],
  difficulty: 2,
  theme: null,
  ...overrides,
});

const graded = (overrides: Partial<SetAnswerResult> = {}): SetAnswerResult => ({
  score: 1,
  total: 1,
  results: [{ correct: true, selected: "A", answer: "A", explanation: "" }],
  script: null,
  translation: null,
  ...overrides,
});

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Listening />
    </MemoryRouter>,
  );
}

/** 最初の出題だけ set を返し、後(次のセットの先読み)は返さない */
const firstSet = (set: QuestionSetView) =>
  vi.mocked(fetchPracticeSet).mockResolvedValueOnce(set).mockReturnValue(new Promise(() => {}));

/** 最初の出題で頼んだ条件(機能・形式・復習か) */
const firstRequest = () => {
  const call = vi.mocked(fetchPracticeSet).mock.calls[0];
  return { feature: call?.[0], type: call?.[1], review: call?.[4] };
};

beforeEach(() => {
  vi.mocked(fetchPracticeSet).mockReset();
  vi.mocked(submitPracticeAnswers).mockReset().mockResolvedValue(graded());
  vi.mocked(warmUpListeningAudio).mockReset();
});
afterEach(cleanup);

describe("リスニング: 形式の切り替え(?type=)と復習(?review=1)", () => {
  for (const path of ["/listening", "/listening?type=toeic-part7"]) {
    it(`${path} は、先頭の形式(TOEIC Part 1)を頼む`, async () => {
      firstSet(listeningSet());
      renderAt(path);
      await screen.findByText("Q1. What does the man want?");
      expect(firstRequest()).toEqual({ feature: "listening", type: "toeic-part1", review: false });
    });
  }

  it("?type= の形式と ?review=1 の復習を付けて頼む", async () => {
    firstSet(listeningSet({ type: "eiken-part3" }));
    renderAt("/listening?type=eiken-part3&review=1");
    await screen.findByText("Q1. What does the man want?");
    expect(firstRequest()).toEqual({ feature: "listening", type: "eiken-part3", review: true });
  });
});

describe("リスニング: 画面の表示", () => {
  it("題名は出さず(内容が分かってしまうため)、表示中のセットの音声プレーヤーを出す。時間制限モードは無い", async () => {
    firstSet(listeningSet());
    renderAt("/listening?type=toeic-part3");
    await screen.findByText("Q1. What does the man want?");
    expect(screen.getByTestId("listening-player").textContent).toBe("l0001");
    expect(screen.queryByText("Booking a meeting room")).toBeNull();
    expect(screen.queryByRole("heading")).toBeNull();
    expect(screen.queryByRole("button", { name: /時間制限モード/ })).toBeNull();
  });

  it("TOEIC Part 1 は写真と音声プレーヤーを出す", async () => {
    firstSet(
      listeningSet({
        type: "toeic-part1",
        image: { src: "listening/part1/l0001.jpg", credit: "Photo by X. CC0." },
      }),
    );
    renderAt("/listening?type=toeic-part1");
    const img = await screen.findByRole("img", { name: "問題の写真" });
    expect(img.getAttribute("src")).toContain("listening/part1/l0001.jpg");
    expect(screen.getByTestId("listening-player")).toBeTruthy();
  });
});

describe("リスニング: 解答後の台本・和訳", () => {
  it("TOEIC Part 3 などは、解答後に台本と和訳を設問の後ろに出す", async () => {
    firstSet(listeningSet());
    vi.mocked(submitPracticeAnswers).mockResolvedValue(
      graded({ script: "Man: I'd like to book a room.", translation: "男性: 部屋を予約したいです。" }),
    );
    renderAt("/listening?type=toeic-part3");
    await screen.findByText("Q1. What does the man want?");
    expect(screen.queryByText("スクリプト")).toBeNull();

    await userEvent.click(screen.getByRole("button", { name: /one/ }));

    expect(await screen.findByText("Man: I'd like to book a room.")).toBeTruthy();
    expect(screen.getByText("スクリプト")).toBeTruthy();
    expect(screen.getByText("男性: 部屋を予約したいです。")).toBeTruthy();
  });

  it("TOEIC Part 2 は、台本を問題ごとに分けてそれぞれの解答の下に出し、まとめた台本・和訳は出さない", async () => {
    firstSet(
      listeningSet({
        type: "toeic-part2",
        questions: [
          { question: "", choices: ["", "", ""] },
          { question: "", choices: ["", "", ""] },
        ],
      }),
    );
    vi.mocked(submitPracticeAnswers).mockResolvedValue(
      graded({
        score: 2,
        total: 2,
        results: [
          { correct: true, selected: "A", answer: "A", explanation: "" },
          { correct: true, selected: "A", answer: "A", explanation: "" },
        ],
        script: [
          "Narrator: Number 1.",
          "Woman: Where is the station?",
          "Man: (A) It's next to the library.",
          "Man: (B) At nine o'clock.",
          "Man: (C) Yes, I do.",
          "Narrator: Number 2.",
          "Man: When does it start?",
        ].join("\n"),
        translation: "和訳の全文",
      }),
    );
    renderAt("/listening?type=toeic-part2");
    await screen.findByText("No. 1");

    for (const group of screen.getAllByRole("group")) {
      await userEvent.click(within(group).getByRole("button", { name: "(A)" }));
    }
    await userEvent.click(screen.getByRole("button", { name: "解答する" }));

    expect(await screen.findByText(/Woman: Where is the station\?/)).toBeTruthy();
    expect(screen.getByText(/Man: When does it start\?/)).toBeTruthy();
    // 音声だけだった問いかけと応答の英文が、解答後は設問・選択肢の位置にも出る
    expect(screen.getByText("Q1. Where is the station?")).toBeTruthy();
    expect(screen.getByRole("button", { name: /\(A\)\s*It's next to the library\./ })).toBeTruthy();
    expect(screen.getAllByText("スクリプト")).toHaveLength(2);
    expect(screen.queryByText(/Narrator: Number/)).toBeNull();
    expect(screen.queryByText("和訳の全文")).toBeNull();
  });
});

describe("リスニング: TOEIC Part 2 は、選ばずに答えを見られる", () => {
  const part2 = () => listeningSet({ type: "toeic-part2", questions: [{ question: "", choices: ["", "", ""] }] });
  const revealed = () =>
    graded({
      score: 0,
      results: [{ correct: false, selected: "", answer: "B", explanation: "解説の文" }],
      script: ["Narrator: Number 1.", "Woman: Where is the station?", "Man: (A) Yes.", "Man: (B) Over there.", "Man: (C) At nine."].join("\n"),
    });

  for (const [name, press] of [
    ["「答えを見る」を押す", () => userEvent.click(screen.getByRole("button", { name: "答えを見る" }))],
    ["Enter を押す", () => userEvent.keyboard("{Enter}")],
  ] as const) {
    it(`${name}と、空の解答を送り、「不正解」とは出さずに答えと台本を出す`, async () => {
      firstSet(part2());
      vi.mocked(submitPracticeAnswers).mockResolvedValue(revealed());
      renderAt("/listening?type=toeic-part2");
      await screen.findByText("No. 1");

      await press();

      expect(await screen.findByText("答え: B")).toBeTruthy();
      expect(vi.mocked(submitPracticeAnswers).mock.calls[0]?.[2]).toEqual([""]);
      expect(screen.getByText("解説の文")).toBeTruthy();
      expect(screen.getByText(/Woman: Where is the station\?/)).toBeTruthy();
      expect(screen.queryByText(/不正解/)).toBeNull();
      expect(screen.queryByRole("button", { name: "答えを見る" })).toBeNull();
      expect(screen.getByRole("button", { name: /次の問題/ })).toBeTruthy();
    });
  }

  it("ほかの形式には「答えを見る」を出さず、Enter でも解答しない", async () => {
    firstSet(listeningSet());
    renderAt("/listening?type=toeic-part3");
    await screen.findByText("Q1. What does the man want?");
    expect(screen.queryByRole("button", { name: "答えを見る" })).toBeNull();
    await userEvent.keyboard("{Enter}");
    expect(submitPracticeAnswers).not.toHaveBeenCalled();
  });
});

describe("リスニング: 次のセットの音声の準備", () => {
  it("解答した時点で、先に選んだ次のセットの音声の準備を始める", async () => {
    vi.mocked(fetchPracticeSet)
      .mockResolvedValueOnce(listeningSet())
      .mockResolvedValueOnce(listeningSet({ id: "l0002" }))
      .mockReturnValue(new Promise(() => {}));
    renderAt("/listening?type=toeic-part3");
    await screen.findByText("Q1. What does the man want?");
    expect(warmUpListeningAudio).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole("button", { name: /one/ }));

    await waitFor(() => expect(warmUpListeningAudio).toHaveBeenCalledWith("l0002"));
  });
});

describe("リスニング: 音声の自動再生", () => {
  for (const [type, auto, delay, pressDelay] of [
    ["toeic-part1", "true", "0", "0"],
    ["toeic-part2", "true", "1000", "0"],
    ["toeic-part3", "false", "0", "1000"],
    ["toeic-part4", "false", "0", "1000"],
    ["eiken-part1", "true", "0", "0"],
  ] as const) {
    it(`${type}: 自動再生 ${auto}、自動の間 ${delay}、押してからの間 ${pressDelay} ミリ秒`, async () => {
      firstSet(listeningSet({ type }));
      renderAt(`/listening?type=${type}`);
      const player = await screen.findByTestId("listening-player");
      expect(["data-auto", "data-delay", "data-press-delay"].map((a) => player.getAttribute(a))).toEqual([auto, delay, pressDelay]);
    });
  }
});
