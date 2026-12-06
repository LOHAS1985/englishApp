// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fetchListeningReveal } from "../../api/client";
import { findChoiceQuestion, findQuestionSet, type LocalQuestionSet } from "../../api/localQuestions";
import { historyRows, refreshHistory, type PracticeFeature } from "../../api/outbox";
import type { AnswerRow } from "../../api/picker";
import Mistakes from "./Mistakes";

vi.mock("../../shared/components/Header", () => ({ default: () => null }));
vi.mock("../listening/ListeningPlayer", () => ({ default: ({ setId }: { setId: string }) => <p>音声 {setId}</p> }));
vi.mock("../../api/client", () => ({ fetchListeningReveal: vi.fn() }));
vi.mock("../../api/localQuestions", () => ({ findChoiceQuestion: vi.fn(), findQuestionSet: vi.fn() }));
vi.mock("../../api/outbox", () => ({ historyRows: vi.fn(), refreshHistory: vi.fn() }));

const ROWS: Record<PracticeFeature, AnswerRow[]> = {
  // g0002 は最後に正解したので出さない
  grammar: [
    { itemId: "g0001", questionNo: 1, correct: false },
    { itemId: "g0002", questionNo: 1, correct: true },
    { itemId: "g0002", questionNo: 1, correct: false },
  ],
  vocab: [],
  reading: [],
  listening: [
    { itemId: "l0001", questionNo: 2, correct: false },
    { itemId: "l0001", questionNo: 1, correct: true },
  ],
};

const LISTENING_SET: LocalQuestionSet = {
  id: "l0001",
  type: "toeic-part3",
  title: "Office move",
  passage: null,
  situation: null,
  graphic: null,
  image: null,
  script: null,
  translation: null,
  questions: [
    { question: "Where are the speakers?", choices: ["Office", "Store", "Bank", "Park"], answer: "A", explanation: "解説1" },
    { question: "What will the man do next?", choices: ["Call", "Email", "Visit", "Wait"], answer: "C", explanation: "訪問すると言っている" },
  ],
  difficulty: 2,
  theme: null,
};

function renderPage() {
  return render(
    <MemoryRouter>
      <Mistakes />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.mocked(historyRows).mockImplementation((feature) => ROWS[feature]);
  vi.mocked(refreshHistory).mockResolvedValue();
  vi.mocked(findChoiceQuestion).mockResolvedValue({
    id: "g0001",
    point: "前置詞と接続詞",
    sentence: "------- the delay, the launch went ahead.",
    choices: [
      { label: "A", text: "Despite" },
      { label: "B", text: "Although" },
      { label: "C", text: "Because" },
      { label: "D", text: "While" },
    ],
    answer: "A",
    explanation: "名詞句の前なので前置詞",
    translation: "遅れにもかかわらず、発売は行われた。",
    difficulty: 2,
  });
  vi.mocked(findQuestionSet).mockResolvedValue(LISTENING_SET);
  vi.mocked(fetchListeningReveal).mockReset();
});
afterEach(cleanup);

describe("間違えた問題の一覧", () => {
  it("技能ごとの件数を出し、最後に間違えた問題を答えと解説つきで出す", async () => {
    renderPage();
    expect(screen.getByRole("tab", { name: "文法 1" })).toBeTruthy();
    expect(screen.getByRole("tab", { name: "リスニング 1" })).toBeTruthy();

    expect(await screen.findByText("------- the delay, the launch went ahead.")).toBeTruthy();
    expect(screen.getByText("名詞句の前なので前置詞")).toBeTruthy();
    expect(screen.getByText("✓ 正解").parentElement?.textContent).toContain("A. Despite");
    expect(findChoiceQuestion).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("button", { name: "文法の復習を解く" })).toBeTruthy();
  });

  it("リスニングは間違えた設問だけを出し、台本は押したときにサーバーから取る", async () => {
    vi.mocked(fetchListeningReveal).mockResolvedValue({ script: "M: I'll visit them.", translation: "男性: 訪ねます。" });
    renderPage();
    await userEvent.click(screen.getByRole("tab", { name: "リスニング 1" }));

    expect(await screen.findByText("Q2. What will the man do next?")).toBeTruthy();
    expect(screen.queryByText(/Where are the speakers/)).toBeNull();
    expect(fetchListeningReveal).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole("button", { name: "台本と和訳を見る" }));
    expect(await screen.findByText("M: I'll visit them.")).toBeTruthy();
    expect(fetchListeningReveal).toHaveBeenCalledWith("l0001");
  });

  it("間違えた問題が無い技能は、その旨を出す", async () => {
    renderPage();
    await userEvent.click(screen.getByRole("tab", { name: "語彙 0" }));
    expect(screen.getByText("語彙の間違えた問題はありません。")).toBeTruthy();
  });

  it("履歴を取り直したら一覧を作り直す(別の端末で解いた分)", async () => {
    let resolve!: () => void;
    vi.mocked(refreshHistory).mockReturnValue(new Promise<void>((r) => (resolve = r)));
    renderPage();
    expect(screen.getByRole("tab", { name: "語彙 0" })).toBeTruthy();

    ROWS.vocab = [{ itemId: "v0001", questionNo: 1, correct: false }];
    resolve();
    await waitFor(() => expect(screen.getByRole("tab", { name: "語彙 1" })).toBeTruthy());
    ROWS.vocab = [];
  });
});
