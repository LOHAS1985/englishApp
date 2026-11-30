// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as api from "../../api/client";
import type { StoryProgress, StorySummary } from "../../api/client";
import Stories from "./Stories";

vi.mock("../../shared/components/Header", () => ({ default: () => null }));
vi.mock("../../api/client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../api/client")>()),
  loadStoryIndex: vi.fn(),
  fetchStoryProgress: vi.fn(),
  cachedStoryProgress: vi.fn(),
}));

const index: StorySummary[] = [
  {
    id: "st900",
    title: "The Test Story",
    titleJa: "テストの物語",
    author: "Someone",
    year: 1900,
    parts: [
      { no: 1, words: 650, paragraphs: 6 },
      { no: 2, words: 620, paragraphs: 6 },
      { no: 3, words: 600, paragraphs: 6 },
    ],
  },
];

const progress = (overrides: Partial<StoryProgress> = {}): StoryProgress => ({
  storyId: "st900",
  bookmarkPart: 1,
  bookmarkParagraph: 0,
  completedParts: [],
  updatedAt: "2026-11-30T10:00:00",
  ...overrides,
});

function renderList() {
  return render(
    <MemoryRouter>
      <Stories />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.mocked(api.loadStoryIndex).mockReset().mockResolvedValue(index);
  vi.mocked(api.cachedStoryProgress).mockReset().mockReturnValue([]);
  vi.mocked(api.fetchStoryProgress).mockReset().mockResolvedValue([]);
});
afterEach(cleanup);

describe("物語の一覧", () => {
  it("読み始めていなければ「読み始める」。話数と語数を出す", async () => {
    renderList();
    expect(await screen.findByText("The Test Story")).toBeTruthy();
    expect(screen.getByText(/全3話 ・ 約1870語/)).toBeTruthy();
    expect(screen.getByText(/0 \/ 3 話を読了/)).toBeTruthy();
    const start = screen.getByRole("link", { name: "読み始める" }) as HTMLAnchorElement;
    expect(start.getAttribute("href")).toBe("/stories/st900/1");
  });

  it("しおりがあれば、続きの話とそのしおりの位置を出す", async () => {
    const saved = [progress({ bookmarkPart: 2, bookmarkParagraph: 3, completedParts: [1] })];
    vi.mocked(api.cachedStoryProgress).mockReturnValue(saved);
    vi.mocked(api.fetchStoryProgress).mockResolvedValue(saved);
    renderList();
    expect(await screen.findByText(/1 \/ 3 話を読了/)).toBeTruthy();
    expect(screen.getByText("しおり: 第2話・4段落目")).toBeTruthy();
    const resume = screen.getByRole("link", { name: "続きから読む(第2話)" }) as HTMLAnchorElement;
    expect(resume.getAttribute("href")).toBe("/stories/st900/2");
    // 読み終えた話には印が付く
    expect(screen.getByText("第1話 ✓")).toBeTruthy();
  });

  it("サーバーの読み進みが届いたら、保存済みの値から置き換える", async () => {
    vi.mocked(api.cachedStoryProgress).mockReturnValue([progress({ completedParts: [1] })]);
    vi.mocked(api.fetchStoryProgress).mockResolvedValue([progress({ bookmarkPart: 3, completedParts: [1, 2] })]);
    renderList();
    expect(await screen.findByText(/2 \/ 3 話を読了/)).toBeTruthy();
    expect(screen.getByRole("link", { name: "続きから読む(第3話)" })).toBeTruthy();
  });

  it("全部読み終えたら「もう一度読む」。取得に失敗しても保存済みの値で出す", async () => {
    vi.mocked(api.cachedStoryProgress).mockReturnValue([progress({ bookmarkPart: 3, completedParts: [1, 2, 3] })]);
    vi.mocked(api.fetchStoryProgress).mockRejectedValue(new Error("通信できません"));
    renderList();
    expect(await screen.findByRole("link", { name: "もう一度読む" })).toBeTruthy();
    expect(screen.getByText(/3 \/ 3 話を読了/)).toBeTruthy();
  });

  it("一覧を読み込めないときは、エラーを出す", async () => {
    vi.mocked(api.loadStoryIndex).mockRejectedValue(new Error("物語の一覧が見つかりません"));
    renderList();
    expect(await screen.findByText("物語の一覧が見つかりません")).toBeTruthy();
  });
});
