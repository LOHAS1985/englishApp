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
  localStorage.clear();
  vi.mocked(historyRows).mockImplementation((feature) => ROWS[feature as PracticeFeature]);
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
  it("開いたときは、画面の一番上を出す(前の画面で下へ送った位置のままにしない)", () => {
    const scrollTo = vi.spyOn(window, "scrollTo").mockImplementation(() => {});
    renderPage();
    expect(scrollTo).toHaveBeenCalledWith(0, 0);
    scrollTo.mockRestore();
  });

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

  it("間違えた理由を選んで保存し、もう一度押すと取り消す", async () => {
    renderPage();
    await screen.findByText("------- the delay, the launch went ahead.");
    const word = screen.getByRole("button", { name: "語句を知らなかった" });
    expect(word.getAttribute("aria-pressed")).toBe("false");

    await userEvent.click(word);
    expect(word.getAttribute("aria-pressed")).toBe("true");
    expect(JSON.parse(localStorage.getItem("englishApp.mistakeReasons") ?? "{}")).toEqual({ "grammar:g0001#1": "word" });

    await userEvent.click(word);
    expect(word.getAttribute("aria-pressed")).toBe("false");
    expect(JSON.parse(localStorage.getItem("englishApp.mistakeReasons") ?? "{}")).toEqual({});
  });

  it("理由の内訳を出し、押すとその理由の設問だけに絞り、いちばん多い理由の対策を案内する", async () => {
    ROWS.listening = [
      { itemId: "l0001", questionNo: 1, correct: false },
      { itemId: "l0001", questionNo: 2, correct: false },
      { itemId: "l0002", questionNo: 1, correct: false },
    ];
    vi.mocked(findQuestionSet).mockImplementation(async (_f, id) => ({ ...LISTENING_SET, id, title: id }));
    renderPage();
    await userEvent.click(screen.getByRole("tab", { name: "リスニング 2" }));
    expect(screen.queryByRole("group", { name: "理由の内訳" })).toBeNull();

    // 選択肢は設問ごとにあるので、各設問の「聞き取れなかった」を押す
    const picks = await screen.findAllByRole("button", { name: "聞き取れなかった" });
    expect(picks).toHaveLength(3);
    await userEvent.click(picks[0]);
    await userEvent.click(picks[1]);
    await userEvent.click((await screen.findAllByRole("button", { name: "語句を知らなかった" }))[2]);

    const summary = screen.getByRole("group", { name: "理由の内訳" });
    expect(summary.textContent).toContain("聞き取れなかった 2");
    expect(summary.textContent).toContain("語句を知らなかった 1");
    expect(summary.textContent).toContain("ディクテーション");

    await userEvent.click(screen.getByRole("button", { name: /^語句を知らなかった 1$/ }));
    expect(screen.getAllByText(/^Q\d\./)).toHaveLength(1);

    await userEvent.click(screen.getByRole("button", { name: /^語句を知らなかった 1$/ }));
    expect(screen.getAllByText(/^Q\d\./)).toHaveLength(3);
    ROWS.listening = [
      { itemId: "l0001", questionNo: 2, correct: false },
      { itemId: "l0001", questionNo: 1, correct: true },
    ];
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
