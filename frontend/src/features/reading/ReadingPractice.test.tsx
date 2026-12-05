// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fetchPracticeSet, submitPracticeAnswers, type QuestionSetView } from "../../api/client";
import ReadingPractice from "./ReadingPractice";

vi.mock("../../shared/components/Header", () => ({ default: () => null }));
vi.mock("../../api/client", () => ({
  fetchPracticeSet: vi.fn(),
  submitPracticeAnswers: vi.fn(),
  registerReadingWord: vi.fn(),
}));

const readingSet = (overrides: Partial<QuestionSetView> = {}): QuestionSetView => ({
  id: "r0001",
  type: "toeic-part7",
  title: "Office Notice",
  passage: "All staff must attend the meeting on Friday.",
  situation: null,
  graphic: null,
  image: null,
  questions: [{ question: "What is the notice about?", choices: ["one", "two", "three", "four"] }],
  difficulty: 2,
  theme: null,
  ...overrides,
});

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <ReadingPractice />
    </MemoryRouter>,
  );
}

/** 最初の出題で頼んだ条件(機能・形式・難易度・復習か) */
const firstRequest = () => {
  const call = vi.mocked(fetchPracticeSet).mock.calls[0];
  return { feature: call?.[0], type: call?.[1], level: call?.[3], review: call?.[4] };
};

beforeEach(() => {
  localStorage.clear();
  vi.mocked(fetchPracticeSet).mockReset().mockResolvedValueOnce(readingSet()).mockReturnValue(new Promise(() => {}));
  vi.mocked(submitPracticeAnswers).mockReset().mockResolvedValue({
    score: 1,
    total: 1,
    results: [{ correct: true, selected: "A", answer: "A", explanation: "" }],
    script: null,
    translation: "全社員は金曜日の会議に出席しなければならない。",
  });
});
afterEach(cleanup);

describe("読解: 形式の切り替え(?type=)", () => {
  it("?type= が無いときは、先頭の形式(TOEIC Part 6)の読解を頼む", async () => {
    renderAt("/reading/practice");
    await screen.findByText("Q1. What is the notice about?");
    expect(firstRequest()).toEqual({ feature: "reading", type: "toeic-part6", level: undefined, review: false });
  });

  it("?type= で指定した形式を頼む", async () => {
    renderAt("/reading/practice?type=eiken-long");
    await screen.findByText("Q1. What is the notice about?");
    expect(firstRequest().type).toBe("eiken-long");
  });

  it("読解に無い形式(リスニングの形式など)を指定されたら、先頭の形式にする", async () => {
    renderAt("/reading/practice?type=toeic-part1");
    await screen.findByText("Q1. What is the notice about?");
    expect(firstRequest().type).toBe("toeic-part6");
  });
});

describe("読解: 復習(?review=1)と難易度(?level=)", () => {
  it("復習のときは、復習と難易度を付けて頼む", async () => {
    renderAt("/reading/practice?type=toeic-part7&review=1&level=3");
    await screen.findByText("Q1. What is the notice about?");
    expect(firstRequest()).toEqual({ feature: "reading", type: "toeic-part7", level: 3, review: true });
  });

  it("復習する設問が残っていなければ、復習が終わったことを知らせる", async () => {
    vi.mocked(fetchPracticeSet).mockReset().mockRejectedValueOnce(new Error("no set"));
    renderAt("/reading/practice?type=toeic-part7&review=1");
    expect(await screen.findByText("今日の復習はすべて終わりました。")).toBeTruthy();
  });
});

describe("読解: 画面の表示", () => {
  it("題名を見出しに出し、本文と時間制限モードの切り替えを出す", async () => {
    renderAt("/reading/practice?type=toeic-part7");
    expect(await screen.findByRole("heading", { name: "Office Notice" })).toBeTruthy();
    expect(screen.getByText("All staff must attend the meeting on Friday.")).toBeTruthy();
    expect(screen.getByRole("button", { name: /時間制限モード: オフ/ })).toBeTruthy();
  });

  it("和訳は解答するまで出さず、解答後に本文の下に出す", async () => {
    renderAt("/reading/practice?type=toeic-part7");
    await screen.findByText("Q1. What is the notice about?");
    expect(screen.queryByText("和訳")).toBeNull();

    await userEvent.click(screen.getByRole("button", { name: /one/ }));
    await userEvent.click(screen.getByRole("button", { name: "解答する" }));

    expect(await screen.findByText("和訳")).toBeTruthy();
    expect(screen.getByText("全社員は金曜日の会議に出席しなければならない。")).toBeTruthy();
  });
});
