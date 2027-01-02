// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as api from "../../api/client";
import type { DictationSet } from "../../api/client";
import { resetSeen } from "../../shared/sessionSeen";
import Dictation from "./Dictation";

const play = vi.fn();
vi.mock("../../shared/components/Header", () => ({ default: () => null }));
vi.mock("./useSegmentAudio", () => ({ useSegmentAudio: () => ({ play, stop: vi.fn() }) }));
vi.mock("../../api/client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../api/client")>()),
  loadDictationSets: vi.fn(),
  recordDictation: vi.fn(),
  fetchDictationHistory: vi.fn(),
}));

const set: DictationSet = {
  setId: "l0001",
  type: "toeic-part3",
  difficulty: 3,
  title: "会議室の予約",
  sentences: [
    { text: "Hi, Daniel.", start: 0, end: 1.25, ja: "こんにちは、ダニエル。" },
    { text: "They have their quarterly review then.", start: 10.22, end: 12.3, ja: "その時間に四半期の報告会があります。" },
  ],
  names: ["daniel"],
};

beforeEach(() => {
  resetSeen();
  play.mockReset();
  vi.mocked(api.loadDictationSets).mockResolvedValue([set]);
  vi.mocked(api.recordDictation).mockReset();
  vi.mocked(api.fetchDictationHistory).mockResolvedValue([
    {
      setId: "l0002", sentenceIndex: 0, expected: "I can't go.", typed: "I go", correctWords: 2, totalWords: 3,
      plays: 1, answeredAt: "2026-12-13T10:00:00",
    },
  ]);
});
afterEach(cleanup);

const renderPage = () =>
  render(
    <MemoryRouter>
      <Dictation />
    </MemoryRouter>,
  );

/** 文の n 語目の空欄 */
const blank = (n: number) => screen.getByLabelText<HTMLInputElement>(`${n}語目`);

describe("Dictation", () => {
  it("1文ずつ区間を再生し、空欄に入れた語を採点して記録する", async () => {
    const user = userEvent.setup();
    renderPage();
    // 始める前に、最近聞き取れなかった語を出す
    expect(await screen.findByText("can't")).toBeTruthy();

    await user.click(screen.getByRole("button", { name: "始める" }));
    expect(play).toHaveBeenLastCalledWith(expect.stringContaining("l0001.mp3"), 0, 1.25, 1, "Hi, Daniel.");
    expect(screen.getByText(/1 \/ 2 文目/)).toBeTruthy();

    // 語の数だけ枠が並ぶ。採点しない語(名前の Daniel)は最初から表示し、空欄にしない
    expect(screen.getByText("Daniel")).toBeTruthy();
    expect(screen.queryByLabelText("2語目")).toBeNull();
    expect((screen.getByRole("button", { name: "答え合わせ" }) as HTMLButtonElement).disabled).toBe(true);
    expect(document.activeElement).toBe(blank(1));
    await user.keyboard("hi{Enter}");
    expect(screen.getByText("✓ 全部書き取れました")).toBeTruthy();
    expect(api.recordDictation).toHaveBeenCalledWith("l0001", 0, "hi|Daniel", 1, expect.any(Number), expect.any(Boolean));
    // 答え合わせのあとに、その文の日本語訳を出す(答える前は出さない)
    expect(screen.getByText("こんにちは、ダニエル。")).toBeTruthy();
    expect(screen.queryByText("その時間に四半期の報告会があります。")).toBeNull();

    await user.click(screen.getByRole("button", { name: "次の文" }));
    expect(play).toHaveBeenLastCalledWith(expect.any(String), 10.22, 12.3, 1, set.sentences[1].text);

    // ゆっくり再生と、聞き直しの回数
    await user.click(screen.getByLabelText("ゆっくり(0.75倍)"));
    await user.click(screen.getByRole("button", { name: "▶ もう一度聞く" }));
    expect(play).toHaveBeenLastCalledWith(expect.any(String), 10.22, 12.3, 0.75, set.sentences[1].text);
    expect(screen.getByText("再生 2 回")).toBeTruthy();

    // 空白で次の空欄へ移る
    expect(blank(1).value).toBe("");
    await user.keyboard("they have the quarter review then");
    expect(blank(3).value).toBe("the");
    expect(document.activeElement).toBe(blank(6));
    await user.click(screen.getByRole("button", { name: "答え合わせ" }));
    // 正解は見せずに、違う2語だけを書き直せるようにする
    expect(screen.queryByText("quarterly")).toBeNull();
    expect(screen.queryByText("その時間に四半期の報告会があります。")).toBeNull();
    expect(screen.getByText("2語が違います")).toBeTruthy();
    expect(screen.queryByLabelText("1語目")).toBeNull();
    expect(blank(3).getAttribute("aria-invalid")).toBe("true");
    expect(document.activeElement).toBe(blank(3));
    await user.keyboard("{Control>}{Enter}{/Control}");
    expect(screen.getByText("6 語のうち 4 語を書き取れました")).toBeTruthy();
    // 違う空欄の下に正しい語を出す
    expect(screen.getByText("their")).toBeTruthy();
    expect(screen.getByText("quarterly")).toBeTruthy();
    expect(screen.getByText("このセットは 2 文中 1 文を全部書き取れました(語の正答率 71%)。")).toBeTruthy();
    expect(api.recordDictation).toHaveBeenLastCalledWith("l0001", 1, "they|have|the|quarter|review|then", 2, expect.any(Number), expect.any(Boolean));

    // セットを出し切ったら、ホームに戻るまで出さない
    await user.click(screen.getByRole("button", { name: "次のセット" }));
    expect(screen.getByText(/すべて出しました/)).toBeTruthy();
  });

  /** 2文目(6語すべて空欄)まで進める */
  const openSecondSentence = async (user: ReturnType<typeof userEvent.setup>) => {
    renderPage();
    await user.click(await screen.findByRole("button", { name: "始める" }));
    await user.keyboard("hi{Enter}");
    await user.click(screen.getByRole("button", { name: "次の文" }));
  };

  it("違う空欄を全部合うまで解き直す。記録と正答率は1回目の結果", async () => {
    const user = userEvent.setup();
    await openSecondSentence(user);
    expect(screen.queryByRole("button", { name: "答えを見る" })).toBeNull();
    await user.keyboard("{Control>}{Enter}{/Control}");
    expect(screen.queryByText("その時間に四半期の報告会があります。")).toBeNull();

    await user.keyboard("they have the quarter review then{Enter}");
    expect(screen.getByRole("button", { name: "答えを見る" })).toBeTruthy();
    // 違っていた語は全体が選ばれていて、打てば置き換わる。空白で次の違う空欄へ移る
    await user.keyboard("their quarter{Enter}");
    expect(screen.getByText("1語が違います")).toBeTruthy();
    expect(document.activeElement).toBe(blank(4));
    await user.keyboard("quarterly{Enter}");

    expect(screen.getByText("6 語のうち 4 語を書き取れました")).toBeTruthy();
    expect(screen.getByText("その時間に四半期の報告会があります。")).toBeTruthy();
    expect(screen.getByText("quarterly")).toBeTruthy();
    expect(screen.getByRole("button", { name: "次のセット" })).toBeTruthy();
    // 記録は1文につき1回(1回目の答え)
    expect(api.recordDictation).toHaveBeenCalledTimes(2);
    expect(api.recordDictation).toHaveBeenLastCalledWith("l0001", 1, "they|have|the|quarter|review|then", 1, expect.any(Number), expect.any(Boolean));
  });

  it("空欄で Tab を押すと、もう一度聞く(フォーカスは動かさない)。Shift+Tab は聞き直さない", async () => {
    const user = userEvent.setup();
    await openSecondSentence(user);
    expect(screen.getByText("再生 1 回")).toBeTruthy();

    await user.keyboard("{Tab}");
    expect(screen.getByText("再生 2 回")).toBeTruthy();
    expect(document.activeElement).toBe(blank(1));

    await user.keyboard("{Shift>}{Tab}{/Shift}");
    expect(screen.getByText("再生 2 回")).toBeTruthy();
  });

  it("空の空欄の Backspace と矢印で前後の空欄へ移り、貼り付けた語は順に入る", async () => {
    const user = userEvent.setup();
    await openSecondSentence(user);
    await user.keyboard("they ");
    expect(document.activeElement).toBe(blank(2));
    await user.keyboard("{Backspace}");
    expect(document.activeElement).toBe(blank(1));
    await user.keyboard("{ArrowRight}");
    expect(document.activeElement).toBe(blank(2));
    await user.keyboard("{ArrowLeft}");
    expect(document.activeElement).toBe(blank(1));

    await user.clear(blank(1));
    await user.paste("they have their quarterly review then");
    expect([1, 2, 3, 4, 5, 6].map((n) => blank(n).value)).toEqual(["they", "have", "their", "quarterly", "review", "then"]);
    await user.keyboard("{Enter}");
    expect(screen.getByText("✓ 全部書き取れました")).toBeTruthy();
  });

  it("日本語入力の変換を確定する Enter では、答え合わせをしない", async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(await screen.findByRole("button", { name: "始める" }));
    await user.keyboard("hi");
    fireEvent.keyDown(blank(1), { key: "Enter", isComposing: true });
    expect(api.recordDictation).not.toHaveBeenCalled();
  });

  it("名前は、聞き取れなかった語の一覧にも並べない", async () => {
    vi.mocked(api.fetchDictationHistory).mockResolvedValue([
      { setId: "l0001", sentenceIndex: 0, expected: "Hi, Daniel.", typed: "", correctWords: 0, totalWords: 1, plays: 1, answeredAt: "2026-12-13T10:00:00" },
    ]);
    renderPage();
    expect(await screen.findByText("hi")).toBeTruthy();
    expect(screen.queryByText("daniel")).toBeNull();
  });
});
