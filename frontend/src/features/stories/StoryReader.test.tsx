// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as api from "../../api/client";
import type { Story, StoryProgress } from "../../api/client";
import StoryReader from "./StoryReader";

vi.mock("../../shared/components/Header", () => ({ default: () => null }));
vi.mock("../../api/client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../api/client")>()),
  loadStory: vi.fn(),
  fetchStoryProgress: vi.fn(),
  cachedStoryProgress: vi.fn(),
  saveStoryProgressCache: vi.fn(),
  saveStoryBookmark: vi.fn(),
  completeStoryPart: vi.fn(),
}));

const story: Story = {
  id: "st900",
  title: "The Test Story",
  titleJa: "テストの物語",
  author: "Someone",
  year: 1900,
  genre: "drama",
  parts: [1, 2].map((no) => ({
    no,
    paragraphs: [
      { en: `Part ${no} first paragraph.`, ja: `第${no}話の最初の段落。` },
      { en: `Part ${no} second paragraph.`, ja: `第${no}話の2つ目の段落。` },
    ],
    questions: [
      { question: "Who spoke?", choices: ["Ann", "Bob", "Cat", "Dan"], answer: "B", explanation: "ボブが話した。" },
      { question: "Where?", choices: ["Here", "There", "Home", "Away"], answer: "C", explanation: "家で話した。" },
    ],
  })),
};

const noProgress: StoryProgress[] = [];

function renderReader(part = 1) {
  return render(
    <MemoryRouter initialEntries={[`/stories/st900/${part}`]}>
      <Routes>
        <Route path="/stories/:id/:part" element={<StoryReader />} />
        <Route path="/stories" element={<p>一覧の画面</p>} />
      </Routes>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.mocked(api.loadStory).mockReset().mockResolvedValue(story);
  vi.mocked(api.cachedStoryProgress).mockReset().mockReturnValue(noProgress);
  vi.mocked(api.fetchStoryProgress).mockReset().mockResolvedValue(noProgress);
  vi.mocked(api.saveStoryBookmark).mockReset().mockResolvedValue({} as StoryProgress);
  vi.mocked(api.saveStoryProgressCache).mockReset();
  vi.mocked(api.completeStoryPart).mockReset().mockResolvedValue({ score: 2, total: 2, results: [], nextPartNo: 2 });
  Element.prototype.scrollIntoView = vi.fn();
});
afterEach(cleanup);

describe("物語の本文", () => {
  it("段落ごとに英文を出し、日本語訳は押すまで隠す。すべて表示もできる", async () => {
    const user = userEvent.setup();
    renderReader();
    expect(await screen.findByText("Part 1 first paragraph.")).toBeTruthy();
    expect(screen.queryByText("第1話の最初の段落。")).toBeNull();

    await user.click(screen.getAllByRole("button", { name: "訳" })[0]);
    expect(screen.getByText("第1話の最初の段落。")).toBeTruthy();
    expect(screen.queryByText("第1話の2つ目の段落。")).toBeNull();

    await user.click(screen.getByRole("button", { name: "すべての訳を表示" }));
    expect(screen.getByText("第1話の2つ目の段落。")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "すべての訳を隠す" }));
    expect(screen.queryByText("第1話の最初の段落。")).toBeNull();
  });
});

describe("しおり", () => {
  it("段落にしおりを付けると、その位置を保存して印を出す", async () => {
    const user = userEvent.setup();
    renderReader();
    await screen.findByText("Part 1 first paragraph.");

    await user.click(screen.getByRole("button", { name: "2段落目にしおりを付ける" }));

    expect(api.saveStoryBookmark).toHaveBeenCalledWith("st900", 1, 1);
    expect(screen.getByRole("button", { name: "2段落目にしおりを付ける" }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByRole("button", { name: "1段落目にしおりを付ける" }).getAttribute("aria-pressed")).toBe("false");
    expect(api.saveStoryProgressCache).toHaveBeenCalled();
  });

  it("保存に失敗しても、画面のしおりは残して読み進められる", async () => {
    vi.mocked(api.saveStoryBookmark).mockRejectedValue(new Error("通信できません"));
    const user = userEvent.setup();
    renderReader();
    await screen.findByText("Part 1 first paragraph.");

    await user.click(screen.getByRole("button", { name: "2段落目にしおりを付ける" }));

    expect(screen.getByRole("button", { name: "2段落目にしおりを付ける" }).getAttribute("aria-pressed")).toBe("true");
  });

  it("保存済みのしおりの段落へ移動して、印を出す", async () => {
    const saved = [
      { storyId: "st900", bookmarkPart: 1, bookmarkParagraph: 1, completedParts: [], updatedAt: "2026-11-30T10:00:00" },
    ];
    vi.mocked(api.cachedStoryProgress).mockReturnValue(saved);
    vi.mocked(api.fetchStoryProgress).mockResolvedValue(saved);
    renderReader();
    await screen.findByText("Part 1 first paragraph.");

    await waitFor(() => expect(Element.prototype.scrollIntoView).toHaveBeenCalled());
    expect(screen.getByRole("button", { name: "2段落目にしおりを付ける" }).getAttribute("aria-pressed")).toBe("true");
  });

  it("別の話のしおりでは、この話は動かさない", async () => {
    const saved = [
      { storyId: "st900", bookmarkPart: 2, bookmarkParagraph: 1, completedParts: [], updatedAt: "2026-11-30T10:00:00" },
    ];
    vi.mocked(api.cachedStoryProgress).mockReturnValue(saved);
    vi.mocked(api.fetchStoryProgress).mockResolvedValue(saved);
    renderReader(1);
    await screen.findByText("Part 1 first paragraph.");

    expect(Element.prototype.scrollIntoView).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "2段落目にしおりを付ける" }).getAttribute("aria-pressed")).toBe("false");
  });
});

describe("理解確認", () => {
  async function answerAll(user: ReturnType<typeof userEvent.setup>) {
    await screen.findByText("Part 1 first paragraph.");
    await user.click(screen.getByRole("button", { name: /\(B\)Bob/ }));
    await user.click(screen.getByRole("button", { name: /\(A\)Here/ }));
  }

  it("答えていない設問があっても解答でき(不正解として数える)、空の答えで記録を送る", async () => {
    const user = userEvent.setup();
    renderReader();
    await screen.findByText("Part 1 first paragraph.");
    expect(screen.getByText("未回答の 2 問は、不正解として数えます")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: /\(B\)Bob/ }));
    expect(screen.getByText("未回答の 1 問は、不正解として数えます")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "解答する" }));

    // 1問目は正解、2問目は未回答(不正解)
    expect(await screen.findByText("1 / 2")).toBeTruthy();
    expect(api.completeStoryPart).toHaveBeenCalledWith("st900", 1, ["B", ""], expect.any(Number), expect.any(String));
  });

  it("解答すると採点・解説・記録の送信を行う", async () => {
    const user = userEvent.setup();
    renderReader();
    await screen.findByText("Part 1 first paragraph.");
    const submit = screen.getByRole("button", { name: "解答する" }) as HTMLButtonElement;

    await answerAll(user);
    expect(screen.queryByText(/不正解として数えます/)).toBeNull();
    await user.click(submit);

    // 1問目は正解、2問目は不正解(正解は C)
    expect(await screen.findByText("1 / 2")).toBeTruthy();
    expect(screen.getByText("ボブが話した。")).toBeTruthy();
    expect(screen.getByText("家で話した。")).toBeTruthy();
    // 設問ごとに正解の選択肢へ「✓ 正解」が付く(2問)。不正解の選択は1つだけ
    expect(screen.getAllByText("✓ 正解")).toHaveLength(2);
    expect(screen.getByText("✕ あなたの選択")).toBeTruthy();
    expect(api.completeStoryPart).toHaveBeenCalledWith("st900", 1, ["B", "A"], expect.any(Number), expect.any(String));
    // 次の話へ進める
    expect((screen.getByRole("link", { name: "次の話へ(第2話)" }) as HTMLAnchorElement).getAttribute("href")).toBe(
      "/stories/st900/2",
    );
  });

  it("最後の話では、次の話へのリンクは出さず、一覧へ戻る", async () => {
    const user = userEvent.setup();
    renderReader(2);
    await screen.findByText("Part 2 first paragraph.");
    await user.click(screen.getByRole("button", { name: /\(B\)Bob/ }));
    await user.click(screen.getByRole("button", { name: /\(C\)Home/ }));
    await user.click(screen.getByRole("button", { name: "解答する" }));

    await screen.findByText("2 / 2");
    expect(screen.queryByRole("link", { name: /次の話へ/ })).toBeNull();
    expect(screen.getByRole("link", { name: "物語の一覧へ" })).toBeTruthy();
  });

  it("記録の送信に失敗したら、採点結果は残して、同じ印で送り直せる", async () => {
    vi.mocked(api.completeStoryPart).mockRejectedValueOnce(new Error("サーバーに接続できません"));
    const user = userEvent.setup();
    renderReader();
    await answerAll(user);
    await user.click(screen.getByRole("button", { name: "解答する" }));

    expect(await screen.findByText(/サーバーに接続できません/)).toBeTruthy();
    expect(screen.getByText("1 / 2")).toBeTruthy();

    await user.click(screen.getByRole("button", { name: "もう一度送る" }));

    await waitFor(() => expect(api.completeStoryPart).toHaveBeenCalledTimes(2));
    const [first, second] = vi.mocked(api.completeStoryPart).mock.calls;
    expect(second[4]).toBe(first[4]);
    await waitFor(() => expect(screen.queryByText(/サーバーに接続できません/)).toBeNull());
  });
});

describe("読み込み", () => {
  it("物語が見つからないときは、エラーを出す", async () => {
    vi.mocked(api.loadStory).mockRejectedValue(new Error("物語が見つかりません"));
    renderReader();
    expect(await screen.findByText("物語が見つかりません")).toBeTruthy();
  });

  it("話の番号が物語に無いときは、見つからないと出す", async () => {
    renderReader(9);
    expect(await screen.findByText("この話は見つかりません。")).toBeTruthy();
  });
});
