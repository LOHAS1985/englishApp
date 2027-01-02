// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { addIdiomCandidate, addWordbookWord, setIdiomImportant, setWordbookImportant } from "../../api/client";
import DictionaryDock from "./DictionaryDock";
import { useExamLock } from "./examLock";

vi.mock("../../api/client", () => ({
  addWordbookWord: vi.fn(),
  addIdiomCandidate: vi.fn(),
  setIdiomImportant: vi.fn(),
  setWordbookImportant: vi.fn(),
  loadIdioms: vi.fn(async () => [
    { id: "i001", phrase: "give up", meaningJa: "〜をあきらめる", example: "Don't **give up**.", exampleJa: "", category: "句動詞", level: "TOEIC", difficulty: 2 },
  ]),
}));

afterEach(cleanup);

const renderAt = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <DictionaryDock />
    </MemoryRouter>,
  );

describe("どの画面でも引ける辞書", () => {
  it("開いて調べ、単語帳に追加できる。閉じると入力は消える", async () => {
    vi.mocked(addWordbookWord).mockResolvedValue({ added: true, word: { word: "abandon" } } as never);
    const user = userEvent.setup();
    renderAt("/grammar");

    await user.click(screen.getByRole("button", { name: /辞書/ }));
    await user.type(screen.getByRole("searchbox", { name: "辞書で調べる語" }), "abandon");
    // 単語帳の語は、品詞ごとの意味と例文を出す
    expect(await screen.findByLabelText("品詞ごとの主な意味", {}, { timeout: 5000 })).toBeTruthy();
    expect(screen.getByText("辞書の意味をすべて見る")).toBeTruthy();

    await user.click(screen.getByRole("button", { name: "単語帳に追加" }));
    expect(addWordbookWord).toHaveBeenCalledWith("abandon");
    expect(await screen.findByText("「abandon」を単語帳に追加しました")).toBeTruthy();

    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).toBeNull();
    await user.click(screen.getByRole("button", { name: /辞書/ }));
    expect(screen.getByRole<HTMLInputElement>("searchbox").value).toBe("");

    // 「閉じる」を押しても同じ
    await user.type(screen.getByRole("searchbox"), "abandon");
    await user.click(screen.getByRole("button", { name: "閉じる" }));
    await user.click(screen.getByRole("button", { name: /辞書/ }));
    expect(screen.getByRole<HTMLInputElement>("searchbox").value).toBe("");
  });

  it("イディオムを引けて、一覧に無い語句は候補に入れられる", async () => {
    vi.mocked(addIdiomCandidate).mockResolvedValue({ id: 1, phrase: "test the waters", status: "PENDING", note: null });
    const user = userEvent.setup();
    renderAt("/grammar");
    await user.click(screen.getByRole("button", { name: /辞書/ }));
    const box = screen.getByRole("searchbox", { name: "辞書で調べる語" });

    await user.clear(box);
    await user.type(box, "gave up");
    expect(await screen.findByText("イディオム", { selector: "dt" }, { timeout: 5000 })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "イディオムの候補に入れる" })).toBeNull();

    // 一覧にあるイディオムは「イディオムに追加」になり、ボタンでも Enter でも単語帳には入れない
    vi.mocked(addWordbookWord).mockReset();
    expect(screen.queryByRole("button", { name: "単語帳に追加" })).toBeNull();
    await user.click(screen.getByRole("button", { name: "イディオムに追加" }));
    expect(await screen.findByText("「give up」はすでにイディオムにあります")).toBeTruthy();
    await user.type(box, "{Enter}");
    expect(addWordbookWord).not.toHaveBeenCalled();

    await user.clear(box);
    await user.type(box, "test the waters");
    await user.click(screen.getByRole("button", { name: "イディオムの候補に入れる" }));
    expect(addIdiomCandidate).toHaveBeenCalledWith("test the waters");
    expect(await screen.findByText("「test the waters」をイディオムの追加候補に入れました")).toBeTruthy();
  });

  it("「/」で開き、Enter で単語帳に追加、Ctrl+Enter で追加して重要語句にする", async () => {
    vi.mocked(addWordbookWord).mockReset().mockResolvedValue({ added: true, word: { id: 7, word: "abandon" } } as never);
    vi.mocked(setWordbookImportant).mockReset().mockResolvedValue({} as never);
    const user = userEvent.setup();
    renderAt("/grammar");

    await user.keyboard("/");
    const box = screen.getByRole<HTMLInputElement>("searchbox");
    expect(box.value).toBe("");
    await user.type(box, "abandon{Enter}");
    expect(await screen.findByText("「abandon」を単語帳に追加しました")).toBeTruthy();
    expect(setWordbookImportant).not.toHaveBeenCalled();

    await user.keyboard("{Control>}{Enter}{/Control}");
    expect(await screen.findByText("「abandon」を単語帳に追加して、重要語句にしました")).toBeTruthy();
    expect(setWordbookImportant).toHaveBeenCalledWith(7, true);
  });

  it("イディオムの一覧にある語句で Ctrl+Enter を押すと、単語帳に入れずにイディオムを重要語句にする", async () => {
    vi.mocked(addWordbookWord).mockReset();
    vi.mocked(setIdiomImportant).mockReset().mockResolvedValue({} as never);
    const user = userEvent.setup();
    renderAt("/grammar");

    await user.keyboard("/");
    await user.type(screen.getByRole("searchbox"), "give up");
    await user.keyboard("{Control>}{Enter}{/Control}");
    expect(await screen.findByText("イディオム「give up」を重要語句にしました")).toBeTruthy();
    expect(setIdiomImportant).toHaveBeenCalledWith("i001", true);
    expect(addWordbookWord).not.toHaveBeenCalled();
  });

  it("模試の実施中はボタンを出さず、終わると戻る", () => {
    function Exam({ active }: { active: boolean }) {
      useExamLock(active);
      return <DictionaryDock />;
    }
    const { rerender } = render(<Exam active />, { wrapper: MemoryRouter });
    expect(screen.queryByRole("button")).toBeNull();
    rerender(<Exam active={false} />);
    expect(screen.getByRole("button", { name: /辞書/ })).toBeTruthy();
  });

  it("辞書ページではボタンを出さない", () => {
    renderAt("/dictionary");
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("開いているときに「/」をもう一度押すと閉じる(検索欄でも。画面のほかの入力欄では文字として入る)", async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={["/grammar"]}>
        <input aria-label="ほかの入力欄" />
        <DictionaryDock />
      </MemoryRouter>,
    );

    await user.keyboard("/");
    await user.type(screen.getByRole("searchbox"), "ab");
    await user.keyboard("/");
    expect(screen.queryByRole("dialog")).toBeNull();

    // 次に開くと空欄(「/」は検索欄に入らない)
    await user.keyboard("/");
    expect(screen.getByRole<HTMLInputElement>("searchbox").value).toBe("");

    const other = screen.getByRole<HTMLInputElement>("textbox", { name: "ほかの入力欄" });
    await user.type(other, "a/b");
    expect(other.value).toBe("a/b");
    expect(screen.getByRole("dialog")).toBeTruthy();
  });
});
