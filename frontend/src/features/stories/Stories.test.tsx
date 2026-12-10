// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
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
    genre: "drama",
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

describe("物語の一覧(番号・ジャンル・絞り込み)", () => {
  const mk = (id: string, title: string, genre: string, author = "Someone"): StorySummary => ({
    id, title, titleJa: title + "(訳)", author, year: 1900, genre, parts: [{ no: 1, words: 600, paragraphs: 6 }],
  });
  const many = [mk("st003", "Third", "mystery"), mk("st001", "First", "drama"), mk("st002", "Second", "drama", "Poe")];

  it("番号順に並べ、ジャンルごとの見出しで区切り、No. を出す", async () => {
    vi.mocked(api.loadStoryIndex).mockResolvedValue(many);
    renderList();
    await screen.findByText("First");
    expect(screen.getByRole("region", { name: "人間ドラマ" })).toBeTruthy();
    expect(screen.getByRole("region", { name: "ミステリー" })).toBeTruthy();
    expect(screen.queryByRole("region", { name: "ホラー・怪奇" })).toBeNull();
    const titles = screen.getAllByRole("heading", { level: 3 }).map((h) => h.textContent);
    expect(titles).toEqual(["First", "Second", "Third"]);
    expect(screen.getByText("No.001")).toBeTruthy();
    expect(screen.getByText((_, el) => el?.tagName === "P" && el.textContent?.startsWith("全 3 作品") === true)).toBeTruthy();
  });

  it("ジャンルのボタンで絞り込める。件数が出て、物語が無いジャンルは押せない", async () => {
    vi.mocked(api.loadStoryIndex).mockResolvedValue(many);
    renderList();
    await screen.findByText("First");
    const genre = screen.getByRole("group", { name: "ジャンル" });
    expect((within(genre).getByRole("button", { name: /ホラー/ }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(within(genre).getByRole("button", { name: /ミステリー/ }));
    expect(screen.getAllByRole("heading", { level: 3 }).map((h) => h.textContent)).toEqual(["Third"]);
    expect(within(genre).getByRole("button", { name: /ミステリー/ }).getAttribute("aria-pressed")).toBe("true");
  });

  it("題名・著者・番号で探せる。当てはまらなければ、その旨を出す", async () => {
    vi.mocked(api.loadStoryIndex).mockResolvedValue(many);
    renderList();
    await screen.findByText("First");
    const box = screen.getByLabelText("題名・著者・番号で探す");
    fireEvent.change(box, { target: { value: "poe" } });
    expect(screen.getAllByRole("heading", { level: 3 }).map((h) => h.textContent)).toEqual(["Second"]);
    fireEvent.change(box, { target: { value: "3" } });
    expect(screen.getAllByRole("heading", { level: 3 }).map((h) => h.textContent)).toEqual(["Third"]);
    fireEvent.change(box, { target: { value: "zzz" } });
    expect(screen.getByText("条件に合う物語はありません。")).toBeTruthy();
  });

  it("読書の状況で絞り込める。読書中があれば、上に「続きから」を出す", async () => {
    vi.mocked(api.loadStoryIndex).mockResolvedValue(many);
    const saved = [progress({ storyId: "st002", bookmarkPart: 1, bookmarkParagraph: 3 })];
    vi.mocked(api.cachedStoryProgress).mockReturnValue(saved);
    vi.mocked(api.fetchStoryProgress).mockResolvedValue(saved);
    renderList();
    await screen.findByText("First");
    expect(screen.getByText("続きから読む")).toBeTruthy();
    expect((screen.getByRole("link", { name: "Secondを続きから読む" }) as HTMLAnchorElement).getAttribute("href")).toBe("/stories/st002/1");
    const status = screen.getByRole("group", { name: "読書の状況" });
    fireEvent.click(within(status).getByRole("button", { name: /読書中/ }));
    expect(screen.getAllByRole("heading", { level: 3 }).map((h) => h.textContent)).toEqual(["Second"]);
    fireEvent.click(within(status).getByRole("button", { name: /未読/ }));
    expect(screen.getAllByRole("heading", { level: 3 }).map((h) => h.textContent)).toEqual(["First", "Third"]);
  });
});
