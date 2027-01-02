// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  fetchWordbookChoice,
  fetchWordbookFill,
  submitWordbookChoice,
  submitWordbookFill,
  setWordbookColor,
  setWordbookImportant,
  type WordbookAnswerResult,
  type WordbookChoiceQuestion,
} from "../../api/client";
import WordbookQuiz from "./WordbookQuiz";
import { resetSeen } from "../../shared/sessionSeen";

// ヘッダーはレベルの取得で API を呼ぶので、この画面の確認には使わない
vi.mock("../../shared/components/Header", () => ({ default: () => null }));
vi.mock("../../api/client", () => ({
  fetchWordbookChoice: vi.fn(),
  fetchWordbookFill: vi.fn(),
  submitWordbookChoice: vi.fn(),
  submitWordbookFill: vi.fn(),
  setWordbookColor: vi.fn(),
  setWordbookImportant: vi.fn(),
  waitWithNotice: <T,>(promise: Promise<T>) => promise,
}));

const question = (wordId: number, word: string): WordbookChoiceQuestion => ({
  wordId,
  word,
  choices: ["延期する", "促進する", "放棄する", "緩和する"],
  level: null,
});

const RESULT: WordbookAnswerResult = {
  correct: true,
  word: "defer",
  meaningJa: "延期する",
  correctAnswer: "延期する",
  exampleEn: null,
  exampleJa: null,
  color: "NONE",
};

/** 後から結果を決められる、取得の待ち */
function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function renderQuiz() {
  return render(
    <MemoryRouter initialEntries={["/wordbook/quiz?type=choice"]}>
      <WordbookQuiz />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  resetSeen();
  vi.mocked(fetchWordbookChoice).mockReset();
  vi.mocked(submitWordbookChoice).mockReset().mockResolvedValue(RESULT);
});
afterEach(cleanup);

describe("単語帳の4択: 次の問題の先読み", () => {
  it("問題を出した時点で次の問題を取りに行き、「次の問題」で待たずに出す", async () => {
    vi.mocked(fetchWordbookChoice)
      .mockResolvedValueOnce(question(1, "defer"))
      .mockResolvedValueOnce(question(2, "alleviate"))
      .mockReturnValue(new Promise(() => {}));

    renderQuiz();
    await waitFor(() => expect(screen.getByText("defer")).toBeTruthy());

    // 解答する前から、表示中の語を除いて次の問題を取りに行っている
    await waitFor(() => expect(fetchWordbookChoice).toHaveBeenCalledTimes(2));
    expect(vi.mocked(fetchWordbookChoice).mock.calls[1]?.[0]).toEqual([1]);

    await userEvent.click(screen.getByRole("button", { name: "延期する" }));
    await userEvent.click(await screen.findByRole("button", { name: "次の問題" }));

    expect(await screen.findByText("alleviate")).toBeTruthy();
    expect(screen.getByText("2問目")).toBeTruthy();
    // 「次の問題」で取り直していない(2問目を出したので、3問目の先読みが1回増えるだけ)
    expect(fetchWordbookChoice).toHaveBeenCalledTimes(3);
  });

  it("先読みが終わる前に「次の問題」を押したら、先読みの結果を待って出す", async () => {
    const prefetch = deferred<WordbookChoiceQuestion>();
    vi.mocked(fetchWordbookChoice)
      .mockResolvedValueOnce(question(1, "defer"))
      .mockReturnValueOnce(prefetch.promise)
      .mockReturnValue(new Promise(() => {}));

    renderQuiz();
    await userEvent.click(await screen.findByRole("button", { name: "延期する" }));
    await userEvent.click(await screen.findByRole("button", { name: "次の問題" }));
    expect(screen.getByText("出題中…")).toBeTruthy();

    prefetch.resolve(question(2, "alleviate"));

    expect(await screen.findByText("alleviate")).toBeTruthy();
  });

  it("先読みに失敗していたら、「次の問題」でその場で取り直す", async () => {
    vi.mocked(fetchWordbookChoice)
      .mockResolvedValueOnce(question(1, "defer"))
      .mockRejectedValueOnce(new Error("通信に失敗しました"))
      .mockResolvedValueOnce(question(3, "relinquish"))
      .mockReturnValue(new Promise(() => {}));

    renderQuiz();
    await userEvent.click(await screen.findByRole("button", { name: "延期する" }));
    await userEvent.click(await screen.findByRole("button", { name: "次の問題" }));

    expect(await screen.findByText("relinquish")).toBeTruthy();
    // 先読みの失敗はエラーとして出さない
    expect(screen.queryByText("通信に失敗しました")).toBeNull();
  });
});

describe("単語帳: 読み方の再生", () => {
  const spoken: string[] = [];

  beforeEach(() => {
    spoken.length = 0;
    // jsdom には読み上げが無いので、話した文字列を記録するだけの代わりを置く
    vi.stubGlobal(
      "SpeechSynthesisUtterance",
      class {
        text: string;
        lang = "";
        rate = 1;
        voice: unknown = null;
        constructor(text: string) {
          this.text = text;
        }
      },
    );
    vi.stubGlobal("speechSynthesis", {
      getVoices: () => [{ name: "Samantha", lang: "en-US" }],
      cancel: vi.fn(),
      speak: (u: { text: string }) => spoken.push(u.text),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("4択は、問題が出たときに英単語を自動で読み上げ、ボタンでも再生できる", async () => {
    vi.mocked(fetchWordbookChoice)
      .mockResolvedValueOnce(question(1, "defer"))
      .mockReturnValue(new Promise(() => {}));

    renderQuiz();
    // 問題が出た時点で自動で1回読む
    await waitFor(() => expect(spoken).toEqual(["defer"]));

    await userEvent.click(await screen.findByRole("button", { name: "「defer」の読み方を再生" }));
    await waitFor(() => expect(spoken).toEqual(["defer", "defer"]));

    await userEvent.click(screen.getByRole("button", { name: "延期する" }));
    await screen.findByRole("button", { name: "次の問題" });
    // 問題の英単語と、正解の表示の2か所にある。解答しても自動では読まない
    const buttons = screen.getAllByRole("button", { name: "「defer」の読み方を再生" });
    expect(buttons).toHaveLength(2);
    await userEvent.click(buttons[1]!);
    await waitFor(() => expect(spoken).toEqual(["defer", "defer", "defer"]));
  });

  it("穴埋めは、問題が出ても自動では読み上げない", async () => {
    vi.mocked(fetchWordbookFill)
      .mockResolvedValueOnce({
        wordId: 1,
        sentence: "Attendance is _____ for all new employees.",
        translation: "出席は、すべての新入社員に義務づけられている。",
        hint: "m________ (9文字)",
        level: null,
      })
      .mockReturnValue(new Promise(() => {}));

    render(
      <MemoryRouter initialEntries={["/wordbook/quiz?type=fill"]}>
        <WordbookQuiz />
      </MemoryRouter>,
    );
    await screen.findByLabelText("英単語");
    expect(spoken).toEqual([]);
  });

  it("読み上げが使えないブラウザでは、再生ボタンを出さない", async () => {
    vi.unstubAllGlobals();
    vi.mocked(fetchWordbookChoice)
      .mockResolvedValueOnce(question(1, "defer"))
      .mockReturnValue(new Promise(() => {}));

    renderQuiz();
    await screen.findByText("defer");
    expect(screen.queryByRole("button", { name: /読み方を再生/ })).toBeNull();
  });
});

describe("単語帳の穴埋め: ヒント", () => {
  it("答えの頭文字と文字数を出す(同義語のどれも入りそうな空欄でも答えが1つに決まる)", async () => {
    vi.mocked(fetchWordbookFill)
      .mockResolvedValueOnce({
        wordId: 1,
        sentence: "Attendance is _____ for all new employees.",
        translation: "出席は、すべての新入社員に義務づけられている。",
        hint: "m________ (9文字)",
        level: null,
      })
      .mockReturnValue(new Promise(() => {}));

    render(
      <MemoryRouter initialEntries={["/wordbook/quiz?type=fill"]}>
        <WordbookQuiz />
      </MemoryRouter>,
    );

    expect(await screen.findByText("Attendance is _____ for all new employees.")).toBeTruthy();
    expect(screen.getByText("m________ (9文字)")).toBeTruthy();
  });
});

describe("単語帳の4択: 採点に失敗したとき", () => {
  it("問題を消さず、選び直せる", async () => {
    vi.mocked(fetchWordbookChoice)
      .mockResolvedValueOnce(question(1, "defer"))
      .mockReturnValue(new Promise(() => {}));
    vi.mocked(submitWordbookChoice)
      .mockRejectedValueOnce(new Error("通信できませんでした"))
      .mockResolvedValueOnce(RESULT);

    renderQuiz();
    await screen.findByText("defer");

    await userEvent.click(screen.getByRole("button", { name: "延期する" }));

    expect((await screen.findByRole("alert")).textContent).toContain("通信できませんでした");
    // 問題と選択肢は残り、もう一度選べる
    expect(screen.getByText("defer")).toBeTruthy();
    const again = screen.getByRole("button", { name: "延期する" }) as HTMLButtonElement;
    expect(again.disabled).toBe(false);

    await userEvent.click(again);
    await waitFor(() => expect(submitWordbookChoice).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
  });
});

describe("単語帳: 品詞ごとの意味", () => {
  it("解答後に、出題の意味のほかの品詞・意味も出す(remedy は名詞と動詞)", async () => {
    vi.mocked(fetchWordbookChoice)
      .mockResolvedValueOnce(question(1, "remedy"))
      .mockReturnValue(new Promise(() => {}));
    vi.mocked(submitWordbookChoice).mockResolvedValue({
      ...RESULT,
      word: "remedy",
      meaningJa: "改善策、治療法",
      correctAnswer: "延期する",
      senses: [
        { pos: "名詞", meaningJa: "治療法、改善策" },
        { pos: "動詞", meaningJa: "を改善する、是正する" },
      ],
    });

    renderQuiz();
    // 解答前は出さない(4択の答えが分かってしまうため)
    await screen.findByText("remedy");
    expect(screen.queryByText("を改善する、是正する")).toBeNull();

    await userEvent.click(screen.getByRole("button", { name: "延期する" }));

    expect(await screen.findByText("を改善する、是正する")).toBeTruthy();
    expect(screen.getByText("動詞")).toBeTruthy();
    expect(screen.getByText("名詞")).toBeTruthy();
  });

  it("品詞の情報が無い語(同梱語に無い語)では、何も出さない", async () => {
    vi.mocked(fetchWordbookChoice)
      .mockResolvedValueOnce(question(1, "defer"))
      .mockReturnValue(new Promise(() => {}));

    renderQuiz();
    await userEvent.click(await screen.findByRole("button", { name: "延期する" }));
    await screen.findByRole("button", { name: "次の問題" });

    expect(screen.queryByLabelText("品詞ごとの主な意味")).toBeNull();
  });
});

describe("単語帳: 答えを見る", () => {
  it("穴埋めは、何も入力しなくても答えを見られる(不正解として記録する)", async () => {
    vi.mocked(fetchWordbookFill)
      .mockResolvedValueOnce({
        wordId: 3,
        sentence: "Attendance is _____ for all new employees.",
        translation: "出席は、すべての新入社員に義務づけられている。",
        hint: "m________ (9文字)",
        level: null,
      })
      .mockReturnValue(new Promise(() => {}));
    vi.mocked(submitWordbookFill).mockReset().mockResolvedValue({
      ...RESULT,
      correct: false,
      word: "mandatory",
      meaningJa: "義務的な",
      correctAnswer: "mandatory",
    });

    render(
      <MemoryRouter initialEntries={["/wordbook/quiz?type=fill"]}>
        <WordbookQuiz />
      </MemoryRouter>,
    );
    await screen.findByText("Attendance is _____ for all new employees.");
    // 入力が空でも押せる(回答は押せない)
    expect(screen.getByRole("button", { name: "回答" }).hasAttribute("disabled")).toBe(true);
    await userEvent.click(screen.getByRole("button", { name: "答えを見る" }));

    expect(vi.mocked(submitWordbookFill).mock.calls[0]?.slice(0, 2)).toEqual([3, ""]);
    expect(await screen.findByText("mandatory", { selector: "span.font-bold" })).toBeTruthy();
    // 自分で答えたわけではないので「不正解」とは出さない
    expect(screen.queryByText("✗ 不正解")).toBeNull();
    expect(screen.queryByRole("button", { name: "答えを見る" })).toBeNull();
    expect(screen.getByRole("button", { name: "次の問題" })).toBeTruthy();
  });

  it("Enter キーでも答えを見られる(4択はどこにも触れずに、穴埋めは空の入力欄で)", async () => {
    vi.mocked(fetchWordbookChoice)
      .mockResolvedValueOnce(question(1, "defer"))
      .mockReturnValue(new Promise(() => {}));
    vi.mocked(submitWordbookChoice).mockResolvedValue({ ...RESULT, correct: false });
    renderQuiz();
    await screen.findByText("defer");
    await userEvent.keyboard("{Enter}");
    expect(vi.mocked(submitWordbookChoice).mock.calls[0]?.slice(0, 2)).toEqual([1, ""]);
    expect(await screen.findByRole("button", { name: "次の問題" })).toBeTruthy();
    cleanup();

    vi.mocked(fetchWordbookFill)
      .mockResolvedValueOnce({
        wordId: 3,
        sentence: "Attendance is _____ for all new employees.",
        translation: "出席は、すべての新入社員に義務づけられている。",
        hint: "m________ (9文字)",
        level: null,
      })
      .mockReturnValue(new Promise(() => {}));
    vi.mocked(submitWordbookFill).mockReset().mockResolvedValue({ ...RESULT, correct: false, word: "mandatory", meaningJa: "義務的な", correctAnswer: "mandatory" });
    render(
      <MemoryRouter initialEntries={["/wordbook/quiz?type=fill"]}>
        <WordbookQuiz />
      </MemoryRouter>,
    );
    await screen.findByText("Attendance is _____ for all new employees.");
    await userEvent.click(screen.getByRole("textbox", { name: "英単語" }));
    await userEvent.keyboard("{Enter}");
    expect(vi.mocked(submitWordbookFill).mock.calls[0]?.slice(0, 2)).toEqual([3, ""]);
    expect(await screen.findByRole("button", { name: "次の問題" })).toBeTruthy();
  });

  it("4択も、選ばずに答えを見られる", async () => {
    vi.mocked(fetchWordbookChoice)
      .mockResolvedValueOnce(question(1, "defer"))
      .mockReturnValue(new Promise(() => {}));
    vi.mocked(submitWordbookChoice).mockResolvedValue({ ...RESULT, correct: false });

    renderQuiz();
    await screen.findByText("defer");
    await userEvent.click(screen.getByRole("button", { name: "答えを見る" }));

    expect(vi.mocked(submitWordbookChoice).mock.calls[0]?.slice(0, 2)).toEqual([1, ""]);
    expect(await screen.findByRole("button", { name: "次の問題" })).toBeTruthy();
    expect(screen.queryByText("✗ 不正解")).toBeNull();
  });
});

describe("単語帳: ホームに戻るまで、出した語を出し直さない", () => {
  it("次の問題を頼むときは、この画面で出した語をすべて除外に渡す(直近5語だけではない)", async () => {
    let id = 0;
    vi.mocked(fetchWordbookChoice).mockImplementation(async () => {
      id++;
      return question(id, `w${id}`);
    });

    renderQuiz();
    for (let n = 1; n <= 7; n++) {
      await userEvent.click(await screen.findByRole("button", { name: "延期する" }));
      await userEvent.click(await screen.findByRole("button", { name: "次の問題" }));
    }

    const last = vi.mocked(fetchWordbookChoice).mock.calls.at(-1)?.[0] ?? [];
    expect(last.length).toBeGreaterThan(5);
    expect(last).toEqual(expect.arrayContaining([1, 2, 3, 4, 5, 6, 7]));
  });
});

describe("単語帳: 出題の画面に水準を出す", () => {
  it("問題番号の横に、水準を点数で出す", async () => {
    vi.mocked(fetchWordbookChoice)
      .mockResolvedValueOnce({ ...question(1, "defer"), level: 3 })
      .mockReturnValue(new Promise(() => {}));
    renderQuiz();
    expect(await screen.findByText("860点")).toBeTruthy();
  });
});

describe("単語帳: 解答後の表示(正誤と正解は単語の領域)", () => {
  it("4択で不正解のときは、正誤だけを出し、正解の訳を単語の領域で強調する", async () => {
    vi.mocked(fetchWordbookChoice).mockResolvedValueOnce(question(1, "defer")).mockReturnValue(new Promise(() => {}));
    vi.mocked(submitWordbookChoice).mockResolvedValue({ ...RESULT, correct: false, correctAnswer: "延期する", meaningJa: "延期する" });
    renderQuiz();
    await userEvent.click(await screen.findByRole("button", { name: "延期する" }));
    expect(await screen.findByText("✗ 不正解")).toBeTruthy();
    // 「正解: …」の行は出さない
    expect(screen.queryByText(/^正解:/)).toBeNull();
    // 正解の訳は、単語の領域の中の強調された語
    expect(screen.getByText("延期する", { selector: "span" }).className).toContain("bg-[#f1f7e8]");
  });
});

describe("単語帳の4択: 選んだ瞬間の正誤", () => {
  it("サーバーの採点を待たずに、正誤を出す", async () => {
    vi.mocked(fetchWordbookChoice)
      .mockResolvedValueOnce({ ...question(1, "defer"), answer: "延期する" })
      .mockReturnValue(new Promise(() => {}));
    const slow = deferred<WordbookAnswerResult>();
    vi.mocked(submitWordbookChoice).mockReturnValue(slow.promise);

    renderQuiz();
    await screen.findByText("defer");
    await userEvent.click(screen.getByRole("button", { name: "促進する" }));

    // 採点の結果はまだ届いていないが、不正解と正解の訳が分かる
    expect(screen.getByText("✗ 不正解")).toBeTruthy();
    expect(screen.getByRole("button", { name: "延期する" }).className).toContain("border-[#6a8a3e]");

    slow.resolve({ ...RESULT, correct: false });
    await waitFor(() => expect(screen.getByRole("button", { name: "次の問題" })).toBeTruthy());
  });
});

describe("単語帳: 終了する", () => {
  it("解答する前は出さず、解答した後に「次の問題」の隣に出す", async () => {
    vi.mocked(fetchWordbookChoice).mockResolvedValueOnce(question(1, "defer")).mockReturnValue(new Promise(() => {}));
    renderQuiz();
    await screen.findByText("defer");
    expect(screen.queryByRole("button", { name: "終了する" })).toBeNull();

    await userEvent.click(screen.getByRole("button", { name: "延期する" }));

    const end = await screen.findByRole("button", { name: "終了する" });
    // 同じ下端の帯に、「次の問題」(広め)と並べる
    const next = screen.getByRole("button", { name: "次の問題" });
    expect(end.parentElement?.parentElement).toBe(next.parentElement?.parentElement);
  });
});

describe("単語帳の4択: 数字キーで色を切り替える", () => {
  it("解答後は 1〜4 で色(無色・赤・黄・青)を切り替え、選択肢は選び直さない", async () => {
    vi.mocked(fetchWordbookChoice)
      .mockResolvedValueOnce(question(1, "defer"))
      .mockReturnValue(new Promise(() => {}));
    vi.mocked(setWordbookColor).mockReset().mockResolvedValue({} as never);
    renderQuiz();
    const user = userEvent.setup();
    await screen.findByText("defer");

    await user.keyboard("1"); // 解答前は選択肢を選ぶ
    expect(submitWordbookChoice).toHaveBeenCalledTimes(1);
    await screen.findByRole("button", { name: "次の問題" });

    await user.keyboard("4");
    await waitFor(() => expect(setWordbookColor).toHaveBeenCalledWith(1, "BLUE"));
    expect(screen.getByRole("button", { name: "青(覚えた)" }).getAttribute("aria-pressed")).toBe("true");
    await user.keyboard("2");
    await waitFor(() => expect(setWordbookColor).toHaveBeenLastCalledWith(1, "RED"));
    expect(submitWordbookChoice).toHaveBeenCalledTimes(1);
  });
});

describe("単語帳の出題: 重要語句だけ", () => {
  const renderImportant = () =>
    render(
      <MemoryRouter initialEntries={["/wordbook/quiz?type=choice&only=important"]}>
        <WordbookQuiz />
      </MemoryRouter>,
    );

  it("重要語句だけを取りに行き、解答後の画面で指定を外せる", async () => {
    vi.mocked(fetchWordbookChoice)
      .mockResolvedValueOnce(question(1, "defer"))
      .mockReturnValue(new Promise(() => {}));
    vi.mocked(submitWordbookChoice).mockResolvedValue({ ...RESULT, important: true });
    vi.mocked(setWordbookImportant).mockReset().mockResolvedValue({} as never);

    renderImportant();
    await screen.findByText("defer");
    expect(screen.getByText("★ 重要語句だけを出題中")).toBeTruthy();
    expect(vi.mocked(fetchWordbookChoice).mock.calls[0]?.[2]).toBe(true);
    await waitFor(() => expect(fetchWordbookChoice).toHaveBeenCalledTimes(2));
    expect(vi.mocked(fetchWordbookChoice).mock.calls[1]?.[2]).toBe(true);

    await userEvent.click(screen.getByRole("button", { name: "延期する" }));
    const button = await screen.findByRole("button", { name: "重要語句" });
    expect(button.getAttribute("aria-pressed")).toBe("true");
    await userEvent.click(button);

    expect(setWordbookImportant).toHaveBeenCalledWith(1, false);
    expect(screen.getByRole("button", { name: "重要語句" }).getAttribute("aria-pressed")).toBe("false");
  });

  it("指定の保存に失敗したら、元の表示に戻して理由を出す", async () => {
    vi.mocked(fetchWordbookChoice)
      .mockResolvedValueOnce(question(1, "defer"))
      .mockReturnValue(new Promise(() => {}));
    vi.mocked(setWordbookImportant).mockReset().mockRejectedValue(new Error("重要語句の変更に失敗しました"));

    renderImportant();
    await screen.findByText("defer");
    await userEvent.click(screen.getByRole("button", { name: "延期する" }));
    await userEvent.click(await screen.findByRole("button", { name: "重要語句" }));

    expect(await screen.findByText("重要語句の変更に失敗しました")).toBeTruthy();
    expect(screen.getByRole("button", { name: "重要語句" }).getAttribute("aria-pressed")).toBe("false");
  });

  it("解答後は Space で指定と解除ができる。「次の問題」にフォーカスがあっても次へは進まない", async () => {
    vi.mocked(fetchWordbookChoice)
      .mockResolvedValueOnce(question(1, "defer"))
      .mockReturnValue(new Promise(() => {}));
    vi.mocked(setWordbookImportant).mockReset().mockResolvedValue({} as never);

    renderImportant();
    await screen.findByText("defer");
    await userEvent.click(screen.getByRole("button", { name: "延期する" }));
    const next = await screen.findByRole("button", { name: "次の問題" });
    await waitFor(() => expect(document.activeElement).toBe(next));

    await userEvent.keyboard(" ");
    expect(setWordbookImportant).toHaveBeenLastCalledWith(1, true);
    expect(screen.getByRole("button", { name: "重要語句" }).getAttribute("aria-pressed")).toBe("true");
    await userEvent.keyboard(" ");
    expect(setWordbookImportant).toHaveBeenLastCalledWith(1, false);
    expect(screen.getByText("1問目")).toBeTruthy();
  });
});
