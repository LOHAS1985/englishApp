// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as api from "../../api/client";
import type { Idiom } from "../../api/client";
import { resetSeen } from "../../shared/sessionSeen";
import IdiomChoice from "./IdiomChoice";

vi.mock("../../shared/components/Header", () => ({ default: () => null }));
vi.mock("../../api/client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../api/client")>()),
  loadIdioms: vi.fn(),
  recordIdiomChoice: vi.fn(),
  fetchIdiomProgress: vi.fn(),
  setIdiomColor: vi.fn(),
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
    expect(screen.getByText("不正解")).toBeTruthy();
    expect(screen.getByRole("button", { name: meaning }).className).toContain("border-[#6a8a3e]");
    expect(vi.mocked(api.recordIdiomChoice)).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("button", { name: "赤(苦手)" }).getAttribute("aria-pressed")).toBe("true");

    await user.click(screen.getByRole("button", { name: "黄(あいまい)" }));
    expect(vi.mocked(api.setIdiomColor)).toHaveBeenCalled();
  });
});
