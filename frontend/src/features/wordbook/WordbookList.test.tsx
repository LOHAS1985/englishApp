// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  fetchWordbookWords,
  setWordbookColor,
  setWordbookExample,
  setWordbookImportant,
  setWordbookMeaning,
  type WordbookWord,
} from "../../api/client";
import WordbookList from "./WordbookList";

vi.mock("../../shared/components/Header", () => ({ default: () => null }));
vi.mock("../../api/client", () => ({
  fetchWordbookWords: vi.fn(),
  setWordbookExample: vi.fn(),
  addWordbookWord: vi.fn(),
  deleteWordbookWord: vi.fn(),
  setWordbookColor: vi.fn(),
  setWordbookMeaning: vi.fn(),
  setWordbookImportant: vi.fn(),
}));

const word = (overrides: Partial<WordbookWord> = {}): WordbookWord => ({
  id: 1,
  word: "abandon",
  meaningJa: "を捨てる",
  exampleEn: "We abandon it.",
  exampleAnswer: "abandon",
  exampleJa: "私たちはそれを捨てる。",
  source: "BUNDLED",
  color: "NONE",
  translationStatus: "DONE",
  createdAt: "2026-11-01T00:00:00",
  timesAsked: 0,
  timesCorrect: 0,
  nextDueDate: null,
  ...overrides,
});

beforeEach(() => {
  vi.mocked(fetchWordbookWords).mockReset().mockResolvedValue([word()]);
  vi.mocked(setWordbookExample).mockReset();
  vi.mocked(setWordbookMeaning).mockReset();
});
afterEach(cleanup);

describe("単語一覧: 例文を直す", () => {
  it("入力した内容で保存すると、一覧の例文が置き換わる", async () => {
    vi.mocked(setWordbookExample).mockResolvedValue(
      word({ exampleEn: "They had to abandon the plan.", exampleJa: "彼らは計画を断念した。" }),
    );
    render(
      <MemoryRouter>
        <WordbookList />
      </MemoryRouter>,
    );

    await openRow("abandon");
    await userEvent.click(screen.getByRole("button", { name: "例文を直す" }));
    const en = screen.getByLabelText("例文(英語)");
    await userEvent.clear(en);
    await userEvent.type(en, "They had to abandon the plan.");
    const ja = screen.getByLabelText("例文の訳");
    await userEvent.clear(ja);
    await userEvent.type(ja, "彼らは計画を断念した。");
    await userEvent.click(screen.getByRole("button", { name: "保存" }));

    expect(setWordbookExample).toHaveBeenCalledWith(
      1,
      "They had to abandon the plan.",
      "abandon",
      "彼らは計画を断念した。",
    );
    // 例文は出題語を強調して出すので、段落の文字全体で探す
    expect(
      await screen.findByText((_, el) => el?.tagName === "P" && el.textContent === "They had to abandon the plan."),
    ).toBeTruthy();
    expect(screen.queryByLabelText("例文(英語)")).toBeNull();
  });

  it("サーバーが断ったら(空欄の語が例文に無いなど)、理由を出して編集を続けられる", async () => {
    vi.mocked(setWordbookExample).mockRejectedValue(new Error("空欄にする語が例文の中に見つかりません"));
    render(
      <MemoryRouter>
        <WordbookList />
      </MemoryRouter>,
    );

    await openRow("abandon");
    await userEvent.click(screen.getByRole("button", { name: "例文を直す" }));
    await userEvent.click(screen.getByRole("button", { name: "保存" }));

    expect(await screen.findByText("空欄にする語が例文の中に見つかりません")).toBeTruthy();
    expect(screen.getByLabelText("例文(英語)")).toBeTruthy();
  });
});

/** 行の詳細(例文・出題の状況・修正)を開く */
const openRow = async (word: string) =>
  userEvent.click(await screen.findByRole("button", { name: `「${word}」の詳細` }));

const many = (count: number): WordbookWord[] =>
  Array.from({ length: count }, (_, i) =>
    word({ id: i + 1, word: `word${String(i + 1).padStart(3, "0")}`, meaningJa: `訳${i + 1}`, exampleEn: null, exampleJa: null }),
  );

function renderList() {
  return render(
    <MemoryRouter>
      <WordbookList />
    </MemoryRouter>,
  );
}

describe("単語一覧: 50語ずつの表示・絞り込み・並べ替え・検索", () => {
  it("最初は50語だけ出し、「もっと見る」で続きを出す", async () => {
    vi.mocked(fetchWordbookWords).mockResolvedValue(many(120));
    renderList();

    await screen.findByText("word001");
    expect(screen.getAllByRole("listitem")).toHaveLength(50);
    expect(screen.queryByText("word051")).toBeNull();

    await userEvent.click(screen.getByRole("button", { name: /もっと見る\(あと 70 語\)/ }));
    expect(screen.getAllByRole("listitem")).toHaveLength(100);
    await userEvent.click(screen.getByRole("button", { name: /もっと見る\(あと 20 語\)/ }));
    expect(screen.getAllByRole("listitem")).toHaveLength(120);
    expect(screen.queryByRole("button", { name: /もっと見る/ })).toBeNull();
  });

  it("「今日の復習」と「未学習」で絞り込める", async () => {
    vi.mocked(fetchWordbookWords).mockResolvedValue([
      word({ id: 1, word: "fresh" }),
      word({ id: 2, word: "due", timesAsked: 2, timesCorrect: 1, nextDueDate: "2000-01-01" }),
      word({ id: 3, word: "later", timesAsked: 2, timesCorrect: 2, nextDueDate: "2999-01-01" }),
    ]);
    renderList();
    await screen.findByText("fresh");

    await userEvent.click(screen.getByRole("button", { name: /今日の復習 1/ }));
    expect(screen.getByText("due")).toBeTruthy();
    expect(screen.queryByText("fresh")).toBeNull();
    expect(screen.queryByText("later")).toBeNull();

    await userEvent.click(screen.getByRole("button", { name: /未学習 1/ }));
    expect(screen.getByText("fresh")).toBeTruthy();
    expect(screen.queryByText("due")).toBeNull();
  });

  it("例文の中の語でも検索できる", async () => {
    vi.mocked(fetchWordbookWords).mockResolvedValue([
      word({ id: 1, word: "abandon", exampleEn: "They left the harbor at dawn." }),
      word({ id: 2, word: "boost", exampleEn: "Sales will grow next year." }),
    ]);
    renderList();
    await screen.findByText("abandon");

    await userEvent.type(screen.getByLabelText("検索"), "harbor");

    expect(screen.getByText("abandon")).toBeTruthy();
    expect(screen.queryByText("boost")).toBeNull();
  });

  it("ABC順に並べ替えられる", async () => {
    vi.mocked(fetchWordbookWords).mockResolvedValue([
      word({ id: 1, word: "cherry" }),
      word({ id: 2, word: "apple" }),
      word({ id: 3, word: "banana" }),
    ]);
    renderList();
    await screen.findByText("cherry");

    await userEvent.selectOptions(screen.getByLabelText("並べ替え"), "ALPHABET");

    const order = screen.getAllByRole("listitem").map((li) => li.querySelector("p")?.textContent?.replace("🔊", "").trim());
    expect(order).toEqual(["apple", "banana", "cherry"]);
  });

  it("出題の状況を出す(未出題・出題回数と正解回数)", async () => {
    vi.mocked(fetchWordbookWords).mockResolvedValue([
      word({ id: 1, word: "fresh" }),
      word({ id: 2, word: "asked", timesAsked: 3, timesCorrect: 2, nextDueDate: "2999-01-01" }),
    ]);
    renderList();

    await openRow("fresh");
    await openRow("asked");
    expect(screen.getByText("まだ出していません")).toBeTruthy();
    // 正解の割合を帯で出す。次の復習日は出さない
    expect(screen.getByText("正解率 67%")).toBeTruthy();
    expect(screen.getByText("2 / 3回")).toBeTruthy();
    expect(screen.queryByText(/次の復習/)).toBeNull();
  });
});

describe("水準", () => {
  it("語の横に水準を出し、水準で絞り込める", async () => {
    vi.mocked(fetchWordbookWords).mockResolvedValue([
      word({ id: 1, word: "agenda", level: 1 }),
      word({ id: 2, word: "cajole", level: 4 }),
    ]);
    render(
      <MemoryRouter>
        <WordbookList />
      </MemoryRouter>,
    );
    await openRow("agenda");
    await openRow("cajole");
    expect(screen.getByText("600点", { selector: "span" })).toBeTruthy();
    expect(screen.getByText("930点", { selector: "span" })).toBeTruthy();

    await userEvent.selectOptions(screen.getByLabelText("レベル"), "4");

    expect(screen.queryByText("agenda")).toBeNull();
    expect(screen.getByText("cajole")).toBeTruthy();
  });
});

describe("単語一覧: 訳を直す", () => {
  it("保存すると訳が置き換わり、編集欄が閉じる", async () => {
    vi.mocked(setWordbookMeaning).mockResolvedValue(word({ meaningJa: "捨てる" }));
    render(
      <MemoryRouter>
        <WordbookList />
      </MemoryRouter>,
    );

    await openRow("abandon");
    await userEvent.click(screen.getByRole("button", { name: "訳を直す" }));
    const meaning = screen.getByLabelText("訳");
    expect((meaning as HTMLInputElement).value).toBe("を捨てる");
    await userEvent.clear(meaning);
    await userEvent.type(meaning, "捨てる");
    await userEvent.click(screen.getByRole("button", { name: "保存" }));

    expect(setWordbookMeaning).toHaveBeenCalledWith(1, "捨てる");
    expect(await screen.findByText("捨てる")).not.toBeNull();
    expect(screen.queryByLabelText("訳")).toBeNull();
  });

  it("保存に失敗したら編集欄を残し、入力を消さない", async () => {
    vi.mocked(setWordbookMeaning).mockRejectedValue(new Error("通信エラー"));
    render(
      <MemoryRouter>
        <WordbookList />
      </MemoryRouter>,
    );

    await openRow("abandon");
    await userEvent.click(screen.getByRole("button", { name: "訳を直す" }));
    await userEvent.click(screen.getByRole("button", { name: "保存" }));

    expect(await screen.findByText("通信エラー")).not.toBeNull();
    expect((screen.getByLabelText("訳") as HTMLInputElement).value).toBe("を捨てる");
  });
});

describe("単語一覧: 色を変える", () => {
  it("保存の応答を待たずに色が変わり、保存に失敗したら元の色に戻す", async () => {
    let reject: (e: Error) => void = () => {};
    vi.mocked(setWordbookColor).mockReturnValue(new Promise((_, r) => (reject = r)));
    render(
      <MemoryRouter>
        <WordbookList />
      </MemoryRouter>,
    );
    const red = await screen.findByRole("button", { name: "赤(苦手)" });
    await userEvent.click(red);
    // 保存の応答はまだなので、色はすでに変わっている
    expect(screen.getByRole("button", { name: "赤(苦手)" }).getAttribute("aria-pressed")).toBe("true");

    reject(new Error("通信できませんでした"));
    await screen.findByText("通信できませんでした");
    expect(screen.getByRole("button", { name: "赤(苦手)" }).getAttribute("aria-pressed")).toBe("false");
  });
});

describe("単語一覧: 重要語句", () => {
  it("指定して、「重要語句」で絞り込める", async () => {
    vi.mocked(fetchWordbookWords).mockResolvedValue([word({ id: 1, word: "alpha" }), word({ id: 2, word: "beta" })]);
    vi.mocked(setWordbookImportant).mockResolvedValue(word({ id: 2, word: "beta", important: true }));
    renderList();
    await screen.findByText("beta");

    const star = screen.getAllByRole("button", { name: "重要語句" })[1]!;
    expect(star.textContent).toBe("☆");
    await userEvent.click(star);
    expect(setWordbookImportant).toHaveBeenCalledWith(2, true);
    expect(screen.getAllByRole("button", { name: "重要語句" })[1]!.textContent).toBe("★");

    await userEvent.click(screen.getByRole("button", { name: "★ 重要語句 1" }));
    expect(screen.getByText("beta")).toBeTruthy();
    expect(screen.queryByText("alpha")).toBeNull();
  });
});
