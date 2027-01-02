// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as api from "../../api/client";
import { pronounce } from "../wordbook/pronounce";
import type { Idiom } from "../../api/client";
import { resetSeen } from "../../shared/sessionSeen";
import IdiomChoice from "./IdiomChoice";

vi.mock("../../shared/components/Header", () => ({ default: () => null }));
vi.mock("../wordbook/pronounce", () => ({ pronounce: vi.fn(), canPronounce: () => false }));
vi.mock("../../api/client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../api/client")>()),
  loadIdioms: vi.fn(),
  recordIdiomChoice: vi.fn(),
  fetchIdiomProgress: vi.fn(),
  setIdiomColor: vi.fn(),
  setIdiomImportant: vi.fn(),
}));

const mk = (id: string, phrase: string, meaningJa: string): Idiom => ({
  id,
  phrase,
  meaningJa,
  example: `We **${phrase}** today.`,
  exampleJa: "今日それをする。",
  category: "句動詞",
  level: "TOEIC",
  difficulty: 2,
});
const list = [mk("i1", "come up with", "〜を思いつく"), mk("i2", "put off", "〜を延期する"), mk("i3", "carry out", "〜を実行する"), mk("i4", "give up", "〜をあきらめる")];

beforeEach(() => {
  resetSeen();
  vi.mocked(api.loadIdioms).mockResolvedValue(list);
  vi.mocked(api.fetchIdiomProgress).mockResolvedValue([]);
  vi.mocked(api.setIdiomColor).mockResolvedValue({} as never);
  vi.mocked(api.recordIdiomChoice).mockReset();
});
afterEach(cleanup);

function open() {
  render(
    <MemoryRouter>
      <IdiomChoice />
    </MemoryRouter>,
  );
}

describe("イディオムの4択(日本語訳を選ぶ)", () => {
  it("選んだらすぐ正誤を出し、間違えると赤になって、色を付け直せる", async () => {
    open();
    const user = userEvent.setup();
    const phrase = (await screen.findAllByText(/^(come up with|put off|carry out|give up)$/))[0].textContent ?? "";
    const meaning = list.find((i) => i.phrase === phrase)!.meaningJa;
    const wrong = list.find((i) => i.phrase !== phrase)!.meaningJa;

    await user.click(screen.getByRole("button", { name: wrong }));
    expect(screen.getByText("✗ 不正解")).toBeTruthy();
    expect(screen.getByRole("button", { name: meaning }).className).toContain("border-[#6a8a3e]");
    expect(vi.mocked(api.recordIdiomChoice)).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("button", { name: "赤(苦手)" }).getAttribute("aria-pressed")).toBe("true");

    await user.click(screen.getByRole("button", { name: "黄(あいまい)" }));
    expect(vi.mocked(api.setIdiomColor)).toHaveBeenCalled();
  });
});

describe("イディオムの4択(読み上げとキー操作)", () => {
  it("問題が出たとき語句を自動で読み上げ、次の問題でも読み上げる", async () => {
    vi.mocked(pronounce).mockClear();
    open();
    const user = userEvent.setup();
    const first = (await screen.findAllByText(/^(come up with|put off|carry out|give up)$/))[0].textContent ?? "";
    expect(vi.mocked(pronounce)).toHaveBeenCalledWith(first);
    await user.keyboard("1");
    await user.keyboard("{Enter}");
    expect(vi.mocked(pronounce)).toHaveBeenCalledTimes(2);
  });

  it("1〜4 / A〜D で選択でき、解答後は Enter で次の問題に進む。解答後はキーを無視する", async () => {
    open();
    const user = userEvent.setup();
    await screen.findAllByText(/^(come up with|put off|carry out|give up)$/);
    await user.keyboard("b");
    expect(screen.getByRole("status")).toBeTruthy();
    expect(vi.mocked(api.recordIdiomChoice)).toHaveBeenCalledTimes(1);
    await user.keyboard("1"); // 解答済みなので選び直さず、色を無色にする
    expect(vi.mocked(api.recordIdiomChoice)).toHaveBeenCalledTimes(1);
    await user.keyboard("3");
    expect(screen.getByRole("button", { name: "黄(あいまい)" }).getAttribute("aria-pressed")).toBe("true");
    await user.keyboard("x"); // 文字のキーは色に使わない
    expect(vi.mocked(api.recordIdiomChoice)).toHaveBeenCalledTimes(1);
    await user.keyboard("{Enter}");
    expect(screen.queryByRole("status")).toBeNull();
  });
});

describe("イディオムの4択(Enter で答えを見る)", () => {
  it("解答前に Enter で答えを見て(空の答えで記録)、もう一度 Enter で次の問題へ進む。押しっぱなしでは動かない", async () => {
    open();
    const user = userEvent.setup();
    await screen.findAllByText(/^(come up with|put off|carry out|give up)$/);
    fireEvent.keyDown(window, { key: "Enter", repeat: true });
    expect(vi.mocked(api.recordIdiomChoice)).not.toHaveBeenCalled();

    await user.keyboard("{Enter}");
    expect(vi.mocked(api.recordIdiomChoice)).toHaveBeenCalledTimes(1);
    expect(vi.mocked(api.recordIdiomChoice)).toHaveBeenCalledWith(expect.any(String), "", expect.any(Number));
    expect(screen.getByRole("status")).toBeTruthy();
    expect(screen.queryByText("✗ 不正解")).toBeNull();

    await user.keyboard("{Enter}");
    expect(screen.queryByRole("status")).toBeNull();
    expect(vi.mocked(api.recordIdiomChoice)).toHaveBeenCalledTimes(1);
  });
});

describe("イディオムの4択(画面の動き)", () => {
  beforeEach(() => {
    vi.mocked(api.loadIdioms).mockResolvedValue(mine);
  });
  const make = (id: string, phrase: string, meaningJa: string, difficulty = 2): Idiom => ({
    id,
    phrase,
    meaningJa,
    example: `We **${phrase}** today.`,
    exampleJa: `今日は${meaningJa}。`,
    category: "句動詞",
    level: "TOEIC",
    difficulty,
  });

  // 訳に同じ漢字の語を含まない4つ(選択肢が必ず4つそろう)
  const mine: Idiom[] = [
    make("i001", "come up with", "〜を思いつく"),
    make("i002", "call off", "〜を中止する"),
    make("i003", "put up with", "〜を我慢する"),
    make("i004", "in charge of", "〜を担当して"),
  ];

  /** 今出ている語句(題として出る1つ)を探す */
  async function currentIdiom(): Promise<Idiom> {
    const group = await screen.findByRole("group", { name: "日本語訳の選択肢" });
    const phrase = await screen.findByText((_, el) => el?.tagName === "P" && mine.some((i) => el.textContent?.startsWith(i.phrase)));
    const idiom = mine.find((i) => phrase.textContent?.startsWith(i.phrase));
    expect(group).toBeTruthy();
    return idiom!;
  }

  describe("イディオムの4択(日本語訳を選ぶ)", () => {
    it("語句と水準を出し、日本語訳の選択肢を4つ出す(正解を含む)", async () => {
      open();
      const idiom = await currentIdiom();
      expect(screen.getByText("1問目")).toBeTruthy();
      expect(screen.getByText("730点")).toBeTruthy();
      const options = within(screen.getByRole("group", { name: "日本語訳の選択肢" })).getAllByRole("button");
      expect(options).toHaveLength(4);
      expect(options.map((b) => b.textContent)).toContain(idiom.meaningJa);
    });

    it("正しい訳を選ぶと正解になり、記録を送り、例文と色の選択を出す", async () => {
      open();
      const idiom = await currentIdiom();
      const user = userEvent.setup();
      await user.click(screen.getByRole("button", { name: idiom.meaningJa }));

      expect(screen.getByText("✓ 正解")).toBeTruthy();
      expect(vi.mocked(api.recordIdiomChoice)).toHaveBeenCalledWith(idiom.id, idiom.id, expect.any(Number));
      expect(screen.getByText(idiom.exampleJa)).toBeTruthy();
      expect(screen.getByRole("button", { name: "青(覚えた)" })).toBeTruthy();
      expect(screen.getByRole("button", { name: "次の問題" })).toBeTruthy();
    });

    it("違う訳を選ぶと不正解になり、選んだ訳のイディオムの ID も送り、赤が選ばれる", async () => {
      open();
      const idiom = await currentIdiom();
      const wrong = mine.find((i) => i.id !== idiom.id && screen.queryByRole("button", { name: i.meaningJa }))!;
      const user = userEvent.setup();
      await user.click(screen.getByRole("button", { name: wrong.meaningJa }));

      expect(screen.getByText("✗ 不正解")).toBeTruthy();
      expect(vi.mocked(api.recordIdiomChoice)).toHaveBeenCalledWith(idiom.id, wrong.id, expect.any(Number));
      expect(screen.getByRole("button", { name: "赤(苦手)" }).getAttribute("aria-pressed")).toBe("true");
      // 解答後は、選択肢を押し直せない
      expect(within(screen.getByRole("group", { name: "日本語訳の選択肢" })).getAllByRole("button").every((b) => (b as HTMLButtonElement).disabled)).toBe(true);
    });

    it("答えを見ると空の答えで記録し、「不正解」とは出さず正解の訳を強調する", async () => {
      open();
      const idiom = await currentIdiom();
      await userEvent.setup().click(screen.getByRole("button", { name: "答えを見る" }));

      expect(vi.mocked(api.recordIdiomChoice)).toHaveBeenCalledWith(idiom.id, "", expect.any(Number));
      expect(screen.queryByText("✗ 不正解")).toBeNull();
      expect(screen.queryByText("✓ 正解")).toBeNull();
      expect(screen.getAllByRole("button", { name: idiom.meaningJa })[0].className).toContain("border-[#6a8a3e]");
      expect(screen.queryByRole("button", { name: "答えを見る" })).toBeNull();
      expect(screen.getByRole("button", { name: "次の問題" })).toBeTruthy();
    });

    it("「次の問題」で、まだ出していない別のイディオムへ進む", async () => {
      open();
      const first = await currentIdiom();
      const user = userEvent.setup();
      await user.click(screen.getByRole("button", { name: first.meaningJa }));
      await user.click(screen.getByRole("button", { name: "次の問題" }));

      expect(await screen.findByText("2問目")).toBeTruthy();
      const second = await currentIdiom();
      expect(second.id).not.toBe(first.id);
    });

    it("出せるイディオムをすべて出したら、ホームに戻るよう案内する", async () => {
      vi.mocked(api.loadIdioms).mockResolvedValue(mine.slice(0, 4));
      open();
      const user = userEvent.setup();
      for (let n = 0; n < 4; n++) {
        const idiom = await currentIdiom();
        await user.click(screen.getByRole("button", { name: idiom.meaningJa }));
        await user.click(screen.getByRole("button", { name: "次の問題" }));
      }
      expect(await screen.findByText(/ホームに戻るまでにすべて出しました/)).toBeTruthy();
    });

    it("読み込みに失敗したら、その文言を出す", async () => {
      vi.mocked(api.loadIdioms).mockRejectedValue(new Error("イディオムを読み込めませんでした"));
      open();
      expect(await screen.findByText("イディオムを読み込めませんでした")).toBeTruthy();
    });
  });

});

describe("イディオムの4択: 重要語句", () => {
  const openImportant = () =>
    render(
      <MemoryRouter initialEntries={["/idioms/choice?only=important"]}>
        <IdiomChoice />
      </MemoryRouter>,
    );
  const marked = { idiomId: "i2", color: "NONE" as const, timesAsked: 0, timesCorrect: 0, reviewStage: null, nextDueDate: null, lastAskedAt: null, important: true };

  it("指定したものだけを出し、解答後に Space で解除できる", async () => {
    vi.mocked(api.fetchIdiomProgress).mockResolvedValue([marked]);
    vi.mocked(api.setIdiomImportant).mockReset().mockResolvedValue(marked);
    const user = userEvent.setup();
    openImportant();

    expect(await screen.findByText("★ 重要語句だけを出題中")).toBeTruthy();
    expect(screen.getByText("put off")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "〜を延期する" }));
    await user.keyboard(" ");

    expect(screen.getByRole("button", { name: "重要語句" }).getAttribute("aria-pressed")).toBe("false");
    await vi.waitFor(() => expect(api.setIdiomImportant).toHaveBeenCalledWith("i2", false));
  });

  it("指定が無ければ、その旨を出す", async () => {
    openImportant();
    expect(await screen.findByText(/重要語句に指定したイディオムがありません/)).toBeTruthy();
  });
});
