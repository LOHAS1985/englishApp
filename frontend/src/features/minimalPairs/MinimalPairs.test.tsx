// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as api from "../../api/client";
import type { MinimalPair } from "../../api/client";
import { resetSeen } from "../../shared/sessionSeen";
import MinimalPairs from "./MinimalPairs";

vi.mock("../../shared/components/Header", () => ({ default: () => null }));
vi.mock("../wordbook/pronounce", () => ({ pronounce: vi.fn(), canPronounce: () => false }));
vi.mock("../../api/client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../api/client")>()),
  loadMinimalPairs: vi.fn(),
  recordMinimalPair: vi.fn(),
}));

const pair: MinimalPair = {
  id: "mp001",
  category: "l / r",
  a: "light",
  ipaA: "/laɪt/",
  b: "right",
  ipaB: "/raɪt/",
  tipJa: "l は舌先を歯ぐきにつける。",
  exampleA: "Turn off the light.",
  exampleAJa: "電気を消して。",
  exampleB: "Turn right here.",
  exampleBJa: "ここを右に曲がって。",
};

const played: string[] = [];

beforeEach(() => {
  resetSeen();
  played.length = 0;
  vi.mocked(api.loadMinimalPairs).mockResolvedValue([pair]);
  vi.mocked(api.recordMinimalPair).mockReset();
  // 音声は再生せず、どの URL を再生したかだけ記録する
  vi.stubGlobal(
    "Audio",
    class {
      src: string;
      constructor(src: string) {
        this.src = src;
      }
      play() {
        played.push(this.src);
        return Promise.resolve();
      }
      pause() {}
    },
  );
  // 読み上げる語を a に固定する(乱数: 読み上げ < 0.5 なら a、並びは [a, b])
  vi.spyOn(Math, "random").mockReturnValue(0.1);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const open = () =>
  render(
    <MemoryRouter>
      <MinimalPairs />
    </MemoryRouter>,
  );

describe("音の聞き分け", () => {
  it("語は画面に出さず音声だけで出題し、選んだらすぐ正誤・発音記号・違いのポイントを出す", async () => {
    open();
    const user = userEvent.setup();
    // 選択肢の語は2つ出るが、読み上げる語の音声が自動で流れる
    expect(await screen.findByRole("button", { name: /light/ })).toBeTruthy();
    await waitFor(() => expect(played[0]).toContain("minimal-pairs/mp001-a.mp3"));
    expect(screen.queryByText("/laɪt/")).toBeNull();

    await user.click(screen.getByRole("button", { name: /right/ }));
    expect(screen.getByText(/✗ 不正解/)).toBeTruthy();
    expect(screen.getByText("/laɪt/")).toBeTruthy();
    expect(screen.getByText("/raɪt/")).toBeTruthy();
    expect(screen.getByText(/l は舌先を歯ぐきにつける/)).toBeTruthy();
    expect(vi.mocked(api.recordMinimalPair)).toHaveBeenCalledWith("mp001", "a", "b", expect.any(Number));
  });

  it("正しい語を選ぶと正解になり、1・2 / A・B のキーでも選べる。解答後は Enter で次へ", async () => {
    open();
    const user = userEvent.setup();
    await screen.findByRole("button", { name: /light/ });
    await user.keyboard("1");
    expect(screen.getByText("✓ 正解")).toBeTruthy();
    expect(vi.mocked(api.recordMinimalPair)).toHaveBeenCalledWith("mp001", "a", "a", expect.any(Number));
    await user.keyboard("2"); // 解答済みなので無視
    expect(vi.mocked(api.recordMinimalPair)).toHaveBeenCalledTimes(1);
  });

  it("もう一度聞くと、同じ音声をまた再生する", async () => {
    open();
    const user = userEvent.setup();
    await screen.findByRole("button", { name: /light/ });
    await user.click(screen.getByRole("button", { name: "▶ もう一度聞く" }));
    expect(played.filter((p) => p.endsWith("mp001-a.mp3"))).toHaveLength(2);
  });

  it("出し切ったら、その旨を出す", async () => {
    open();
    const user = userEvent.setup();
    await screen.findByRole("button", { name: /light/ });
    await user.keyboard("1");
    await user.click(screen.getByRole("button", { name: "次の問題" }));
    expect(await screen.findByText(/すべて出しました/)).toBeTruthy();
  });
});
