// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fetchListeningScript } from "../../api/client";
import { takePreparedAudio, type Prepared } from "./audioPrepare";
import ListeningPlayer from "./ListeningPlayer";

vi.mock("../../api/client", () => ({ fetchListeningScript: vi.fn() }));
vi.mock("./audioPrepare", () => ({ takePreparedAudio: vi.fn(), prepareAudio: vi.fn() }));

const prepared = (value: Prepared) => vi.mocked(takePreparedAudio).mockReturnValue(Promise.resolve(value));

beforeEach(() => {
  vi.mocked(fetchListeningScript).mockReset();
  vi.mocked(takePreparedAudio).mockReset();
  vi.stubGlobal("speechSynthesis", { cancel: vi.fn(), speak: vi.fn(), getVoices: () => [] });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("ListeningPlayer: 再生に失敗したとき", () => {
  it("ブラウザの読み上げ用の台本を取れなくても、「準備中」で固まらず、もう一度押せる", async () => {
    prepared({ kind: "browser" });
    vi.mocked(fetchListeningScript).mockRejectedValue(new Error("offline"));

    render(<ListeningPlayer setId="l1" />);
    await userEvent.click(screen.getByRole("button", { name: "▶ 再生" }));

    expect(await screen.findByText("音声を再生できませんでした")).toBeTruthy();
    const button = screen.getByRole("button", { name: "▶ 再生" }) as HTMLButtonElement;
    expect(button.disabled).toBe(false);
  });

  it("模試のように聞き直せない設定でも、一度も再生できていなければ再生済みにしない", async () => {
    prepared({ kind: "browser" });
    vi.mocked(fetchListeningScript).mockRejectedValue(new Error("offline"));

    render(<ListeningPlayer setId="l1" allowReplay={false} />);
    await userEvent.click(screen.getByRole("button", { name: "▶ 再生" }));

    await screen.findByText("音声を再生できませんでした");
    expect(screen.queryByText(/再生済み/)).toBeNull();
    expect((screen.getByRole("button", { name: "▶ 再生" }) as HTMLButtonElement).disabled).toBe(false);
  });

  it("音声ファイルの再生が拒否されたときも、エラーを出して聞き直せる", async () => {
    prepared({ kind: "audio", urls: ["https://example.test/a.mp3"], first: null });
    class RejectingAudio {
      currentTime = 0;
      onended: (() => void) | null = null;
      onerror: (() => void) | null = null;
      play() {
        return Promise.reject(new Error("NotAllowedError"));
      }
      pause() {}
    }
    vi.stubGlobal("Audio", RejectingAudio);

    render(<ListeningPlayer setId="l1" allowReplay={false} />);
    await userEvent.click(screen.getByRole("button", { name: "▶ 再生" }));

    expect(await screen.findByText("音声を再生できませんでした")).toBeTruthy();
    expect(screen.queryByText(/再生済み/)).toBeNull();
  });
});

describe("ListeningPlayer: 聞き直し", () => {
  /** 再生するとすぐ終わる音声 */
  const play = vi.fn();
  class EndingAudio {
    currentTime = 0;
    onended: (() => void) | null = null;
    onerror: (() => void) | null = null;
    play() {
      play();
      setTimeout(() => this.onended?.(), 0);
      return Promise.resolve();
    }
    pause() {}
  }

  it("練習(既定)では、聞き終えたあとも「再生」で聞き直せる", async () => {
    play.mockClear();
    prepared({ kind: "audio", urls: ["https://example.test/a.mp3"], first: null });
    vi.stubGlobal("Audio", EndingAudio);

    render(<ListeningPlayer setId="l1" />);
    await userEvent.click(screen.getByRole("button", { name: "▶ 再生" }));
    await userEvent.click(await screen.findByRole("button", { name: "▶ 再生" }));

    await waitFor(() => expect(play).toHaveBeenCalledTimes(2));
    expect(screen.queryByText(/再生済み/)).toBeNull();
  });

  it("模試(聞き直せない設定)では、聞き終えたら再生済みになる", async () => {
    prepared({ kind: "audio", urls: ["https://example.test/a.mp3"], first: null });
    vi.stubGlobal("Audio", EndingAudio);

    render(<ListeningPlayer setId="l1" allowReplay={false} />);
    await userEvent.click(screen.getByRole("button", { name: "▶ 再生" }));

    const done = (await screen.findByRole("button", { name: /再生済み/ })) as HTMLButtonElement;
    expect(done.disabled).toBe(true);
  });
});

describe("ListeningPlayer: 間を置いた自動再生(TOEIC Part 2)", () => {
  const play = vi.fn(() => Promise.resolve());
  class CountingAudio {
    currentTime = 0;
    onended: (() => void) | null = null;
    onerror: (() => void) | null = null;
    play = play;
    pause() {}
  }
  const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
  const player = () => <ListeningPlayer setId="l1-1" autoPlay autoPlayDelayMs={1000} />;

  beforeEach(() => {
    vi.useFakeTimers();
    play.mockClear();
    prepared({ kind: "audio", urls: ["https://example.test/a.mp3"], first: null });
    vi.stubGlobal("Audio", CountingAudio);
  });
  afterEach(() => vi.useRealTimers());

  it("問題が出てから1秒たつまでは流さず、1秒後に流す", async () => {
    render(player());
    await wait(999);
    expect(play).not.toHaveBeenCalled();
    await wait(1);
    expect(play).toHaveBeenCalledTimes(1);
  });

  it("待つ間に再生ボタンを押したら、すぐ流して、あとから重ねて流さない", async () => {
    render(player());
    await wait(500);
    fireEvent.click(screen.getByRole("button", { name: "▶ 再生" }));
    await wait(0);
    expect(play).toHaveBeenCalledTimes(1);
    await wait(2000);
    expect(play).toHaveBeenCalledTimes(1);
  });

  it("待つ間に次の問題へ移ったら、前の問題の音声は流さない", async () => {
    const view = render(player());
    await wait(500);
    view.unmount();
    await wait(2000);
    expect(play).not.toHaveBeenCalled();
  });
});

describe("ListeningPlayer: ボタンを押して1秒後の再生(TOEIC Part 3・4)", () => {
  /** play() したときに無音だったかを残す */
  const plays: boolean[] = [];
  class MutableAudio {
    currentTime = 0;
    muted = false;
    onended: (() => void) | null = null;
    onerror: (() => void) | null = null;
    play() {
      plays.push(this.muted);
      return Promise.resolve();
    }
    pause() {}
  }
  const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
  const press = async (name: string) => {
    fireEvent.click(screen.getByRole("button", { name }));
    await wait(0);
  };

  beforeEach(() => {
    vi.useFakeTimers();
    plays.length = 0;
    const first = new MutableAudio() as unknown as HTMLAudioElement;
    prepared({ kind: "audio", urls: ["https://example.test/a.mp3"], first });
  });
  afterEach(() => vi.useRealTimers());

  it("押した時点では無音で要素を使えるようにするだけで、1秒後に音を出して流す", async () => {
    render(<ListeningPlayer setId="l1" playDelayMs={1000} />);
    await wait(0);
    expect(plays).toEqual([]);
    await press("▶ 再生");
    expect(plays).toEqual([true]);
    await wait(999);
    expect(plays).toEqual([true]);
    await wait(1);
    expect(plays).toEqual([true, false]);
  });

  it("聞き直せない設定で、待つ間に停止したら流さず、再生済みにもしない", async () => {
    render(<ListeningPlayer setId="l1" allowReplay={false} playDelayMs={1000} />);
    await wait(0);
    await press("▶ 再生");
    await wait(500);
    await press("停止");
    await wait(2000);
    expect(plays).toEqual([true]);
    expect((screen.getByRole("button", { name: "▶ 再生" }) as HTMLButtonElement).disabled).toBe(false);
  });

  it("待つ間に次の問題へ移ったら流さない", async () => {
    const view = render(<ListeningPlayer setId="l1" playDelayMs={1000} />);
    await wait(0);
    await press("▶ 再生");
    view.unmount();
    await wait(2000);
    expect(plays).toEqual([true]);
  });
});
