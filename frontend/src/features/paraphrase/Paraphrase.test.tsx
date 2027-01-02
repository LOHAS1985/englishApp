// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as api from "../../api/client";
import type { ParaphraseQuestion } from "../../api/client";
import { resetSeen } from "../../shared/sessionSeen";
import Paraphrase from "./Paraphrase";

vi.mock("../../shared/components/Header", () => ({ default: () => null }));
vi.mock("../../api/client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../api/client")>()),
  loadParaphraseQuestions: vi.fn(),
  recordParaphrase: vi.fn(),
}));

const word: ParaphraseQuestion = {
  id: "pp001",
  kind: "word",
  difficulty: 2,
  sentence: "The manager asked the staff to refrain from using personal phones.",
  target: "refrain from",
  choices: [
    { label: "A", text: "keep" },
    { label: "B", text: "avoid" },
    { label: "C", text: "start" },
    { label: "D", text: "enjoy" },
  ],
  answer: "B",
  explanation: "refrain from は「~を控える」で avoid に近い。",
  translation: "部長は、私用の電話を使うのを控えるよう求めた。",
};

const sentence: ParaphraseQuestion = {
  id: "pp002",
  kind: "sentence",
  difficulty: 4,
  sentence: "Rarely does the committee approve a proposal on the first review.",
  target: null,
  choices: [
    { label: "A", text: "The committee usually approves proposals at once." },
    { label: "B", text: "Proposals are not reviewed at all." },
    { label: "C", text: "Most proposals are not approved the first time." },
    { label: "D", text: "Each proposal is reviewed only once." },
  ],
  answer: "C",
  explanation: "Rarely は「めったに~ない」。",
  translation: "委員会が、最初の審査で提案を承認することはめったにない。",
};

beforeEach(() => {
  resetSeen();
  vi.mocked(api.loadParaphraseQuestions).mockResolvedValue([word]);
  vi.mocked(api.recordParaphrase).mockReset();
});
afterEach(cleanup);

function renderPage() {
  return render(
    <MemoryRouter>
      <Paraphrase />
    </MemoryRouter>,
  );
}

describe("言い換えドリル", () => {
  it("語句の言い換えは、下線の語句と4つの選択肢を出す", async () => {
    renderPage();
    const target = await screen.findByText("refrain from");
    expect(target.className).toContain("underline");
    expect(screen.getByText(/下線の表現に最も近い意味/)).toBeTruthy();
    expect(screen.getAllByRole("button", { name: /^[A-D]/ })).toHaveLength(4);
  });

  it("正解を選ぶと記録して、解説と和訳を出す", async () => {
    renderPage();
    await screen.findByText("refrain from");
    await userEvent.click(screen.getByRole("button", { name: /B\s*avoid/ }));

    expect(api.recordParaphrase).toHaveBeenCalledWith("pp001", "B", expect.any(Number), true);
    expect(screen.getByRole("status").textContent).toContain("✓ 正解");
    expect(screen.getByText(/refrain from は「~を控える」/)).toBeTruthy();
    expect(screen.getByText(/部長は、私用の電話/)).toBeTruthy();
  });

  it("間違えると正解を示し、選択肢は押せなくなる", async () => {
    renderPage();
    await screen.findByText("refrain from");
    await userEvent.click(screen.getByRole("button", { name: /A\s*keep/ }));

    expect(screen.getByRole("status").textContent).toContain("✗ 不正解(正解は B. avoid)");
    expect((screen.getByRole("button", { name: /C\s*start/ }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("文の言い換えは、下線なしで同じ内容を選ばせる", async () => {
    vi.mocked(api.loadParaphraseQuestions).mockResolvedValue([sentence]);
    renderPage();
    expect(await screen.findByText(sentence.sentence)).toBeTruthy();
    expect(screen.getByText(/同じ内容を表しているもの/)).toBeTruthy();
  });

  it("キーボードの A〜D で選び、Enter で次の問題に進む", async () => {
    vi.mocked(api.loadParaphraseQuestions).mockResolvedValue([word, sentence]);
    renderPage();
    await screen.findByText(/下線の表現|同じ内容を表している/);
    const first = screen.queryByText("refrain from") ? word : sentence;
    await userEvent.keyboard(first.answer.toLowerCase());
    expect(screen.getByRole("status").textContent).toContain("✓ 正解");
    await userEvent.keyboard("{Enter}");
    expect(screen.queryByRole("status")).toBeNull();
    expect(api.recordParaphrase).toHaveBeenCalledTimes(1);
  });
});
