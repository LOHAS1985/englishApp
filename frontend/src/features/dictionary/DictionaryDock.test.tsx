// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { addWordbookWord } from "../../api/client";
import DictionaryDock from "./DictionaryDock";
import { useExamLock } from "./examLock";

vi.mock("../../api/client", () => ({ addWordbookWord: vi.fn() }));

afterEach(cleanup);

const renderAt = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <DictionaryDock />
    </MemoryRouter>,
  );

describe("どの画面でも引ける辞書", () => {
  it("開いて調べ、単語帳に追加できる。閉じても入力は残る", async () => {
    vi.mocked(addWordbookWord).mockResolvedValue({ added: true, word: { word: "abandon" } } as never);
    const user = userEvent.setup();
    renderAt("/grammar");

    await user.click(screen.getByRole("button", { name: /辞書/ }));
    await user.type(screen.getByRole("searchbox", { name: "辞書で調べる語" }), "abandon");
    expect(await screen.findByText("単語帳の意味", {}, { timeout: 5000 })).toBeTruthy();

    await user.click(screen.getByRole("button", { name: "単語帳に追加" }));
    expect(addWordbookWord).toHaveBeenCalledWith("abandon");
    expect(await screen.findByText("「abandon」を単語帳に追加しました")).toBeTruthy();

    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).toBeNull();
    await user.click(screen.getByRole("button", { name: /辞書/ }));
    expect(screen.getByRole<HTMLInputElement>("searchbox").value).toBe("abandon");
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
});
