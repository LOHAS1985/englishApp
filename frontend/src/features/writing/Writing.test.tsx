// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fetchWritingQuestion, scoreWritingAnswer, type ScoreResult, type WritingQuestion } from "../../api/client";
import { loadDraft, saveDraft } from "../../shared/draft";
import Writing from "./Writing";

vi.mock("../../shared/components/Header", () => ({ default: () => null }));
vi.mock("../../api/client", () => ({ fetchWritingQuestion: vi.fn(), scoreWritingAnswer: vi.fn() }));

const QUESTION: WritingQuestion = {
  id: "w0001",
  type: "opinion",
  prompt: "Write an essay on the given TOPIC.",
  topic: "Should cities ban cars?",
  points: ["Cost", "Health"],
  passage: null,
  minWords: 120,
  maxWords: 150,
  theme: null,
};

const renderWriting = () =>
  render(
    <MemoryRouter initialEntries={["/writing?type=opinion"]}>
      <Writing />
    </MemoryRouter>,
  );

beforeEach(() => {
  localStorage.clear();
  vi.mocked(fetchWritingQuestion).mockReset();
});
afterEach(cleanup);

describe("ライティング: 下書きの復元", () => {
  it("下書きのお題を取得できなくても、下書きを消さず、もう一度試せる", async () => {
    saveDraft("writing-opinion", "w0001", "My opinion is that");
    vi.mocked(fetchWritingQuestion).mockRejectedValueOnce(new Error("通信できませんでした")).mockResolvedValue(QUESTION);

    renderWriting();

    expect(await screen.findByText(/前回の下書きのお題を取得できませんでした/)).toBeTruthy();
    expect(loadDraft("writing-opinion")?.value).toBe("My opinion is that");

    await userEvent.click(screen.getByRole("button", { name: "もう一度試す" }));

    // 同じお題と下書きが戻る
    expect(await screen.findByText("Should cities ban cars?")).toBeTruthy();
    expect((screen.getByLabelText(/回答/) as HTMLTextAreaElement).value).toBe("My opinion is that");
  });

  it("取得できていないまま新しいお題を出すときは、下書きを破棄してよいか確かめる", async () => {
    saveDraft("writing-opinion", "w0001", "My opinion is that");
    vi.mocked(fetchWritingQuestion).mockRejectedValueOnce(new Error("通信できませんでした"));
    renderWriting();
    await screen.findByText(/前回の下書きのお題を取得できませんでした/);

    // 取り消すと、下書きも画面もそのまま
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    await userEvent.click(screen.getByRole("button", { name: "問題を出題する" }));
    expect(confirm).toHaveBeenCalled();
    expect(loadDraft("writing-opinion")).not.toBeNull();
    expect(fetchWritingQuestion).toHaveBeenCalledTimes(1);

    // 破棄に同意すると、新しいお題を出す
    confirm.mockReturnValue(true);
    vi.mocked(fetchWritingQuestion).mockResolvedValueOnce({ ...QUESTION, id: "w0002", topic: "Another topic" });
    await userEvent.click(screen.getByRole("button", { name: "問題を出題する" }));
    await waitFor(() => expect(screen.getByText("Another topic")).toBeTruthy());
    confirm.mockRestore();
  });
});

const score = (content: number, structure: number, vocabulary: number, grammar: number, feedback: string): ScoreResult => ({
  content: { score: content, feedback: `内容: ${feedback}` },
  structure: { score: structure, feedback: `構成: ${feedback}` },
  vocabulary: { score: vocabulary, feedback: `語彙: ${feedback}` },
  grammar: { score: grammar, feedback: `文法: ${feedback}` },
  total: content + structure + vocabulary + grammar,
});

describe("ライティング: 書き直して再採点", () => {
  it("前回のフィードバックを見ながら同じ答案を直し、再採点すると前回との差を出す", async () => {
    vi.mocked(fetchWritingQuestion).mockResolvedValue(QUESTION);
    vi.mocked(scoreWritingAnswer)
      .mockReset()
      .mockResolvedValueOnce(score(2, 2, 3, 3, "理由が弱い"))
      .mockResolvedValueOnce(score(3, 3, 3, 3, "よくなった"));
    renderWriting();
    await userEvent.click(await screen.findByRole("button", { name: "問題を出題する" }));
    const answer = await screen.findByRole("textbox");
    await userEvent.type(answer, "Cars should be banned.");
    await userEvent.click(screen.getByRole("button", { name: "採点する" }));

    // 採点後は答案を書き換えられず、書き直すときだけ編集できる
    await screen.findByText("内容: 理由が弱い");
    expect((answer as HTMLTextAreaElement).readOnly).toBe(true);
    expect(screen.queryByRole("button", { name: "採点する" })).toBeNull();

    await userEvent.click(screen.getByRole("button", { name: "書き直して再採点" }));
    expect((answer as HTMLTextAreaElement).readOnly).toBe(false);
    expect((answer as HTMLTextAreaElement).value).toBe("Cars should be banned.");
    expect(screen.getByText("前回の採点(1回目): 10 / 16")).toBeTruthy();
    expect(screen.getAllByText(/理由が弱い/)).toHaveLength(4);

    await userEvent.type(answer, " They cause pollution.");
    await userEvent.click(screen.getByRole("button", { name: "再採点する" }));

    expect(await screen.findByText(/2回目の採点。前回 10 → 今回 12/)).toBeTruthy();
    expect(screen.getByText("(+2)")).toBeTruthy();
    expect(vi.mocked(scoreWritingAnswer).mock.calls[1]?.[1]).toBe("Cars should be banned. They cause pollution.");
  });
});
