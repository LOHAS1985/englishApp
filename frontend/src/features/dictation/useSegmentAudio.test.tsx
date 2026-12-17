// @vitest-environment jsdom
import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useSegmentAudio } from "./useSegmentAudio";

const pronounce = vi.fn();
vi.mock("../wordbook/pronounce", () => ({ pronounce: (t: string) => pronounce(t) }));

/** 読み込みに失敗する音声(まだ作られていない mp3)。error は1度しか出さない */
class BrokenAudio extends EventTarget {
  static created = 0;
  dataset: Record<string, string> = {};
  preload = "";
  src = "";
  readyState = 0;
  error: { code: number } | null = null;
  currentTime = 0;
  playbackRate = 1;
  ended = false;
  constructor() {
    super();
    BrokenAudio.created += 1;
    setTimeout(() => {
      this.error = { code: 4 };
      this.dispatchEvent(new Event("error"));
    }, 0);
  }
  pause() {}
  play() {
    return Promise.reject(new Error("not loaded"));
  }
}

describe("useSegmentAudio", () => {
  beforeEach(() => {
    pronounce.mockReset();
    BrokenAudio.created = 0;
    vi.stubGlobal("Audio", BrokenAudio);
  });
  afterEach(() => vi.unstubAllGlobals());

  it("音声を読み込めなかったあと、もう一度押しても読み上げに切り替わる(何も起こらないままにしない)", async () => {
    const { result } = renderHook(() => useSegmentAudio());
    act(() => result.current.play("/a.mp3", 0, 1, 1, "Hello there."));
    await act(async () => {
      await new Promise((r) => setTimeout(r, 5));
    });
    expect(pronounce).toHaveBeenCalledTimes(1);

    // 2回目: error はもう出ないが、すぐ読み上げに切り替える。読み込み直しもしない
    act(() => result.current.play("/a.mp3", 0, 1, 1, "Hello there."));
    expect(pronounce).toHaveBeenCalledTimes(2);
    act(() => result.current.play("/a.mp3", 0, 1, 1, "Hello there."));
    expect(pronounce).toHaveBeenCalledTimes(3);
    expect(BrokenAudio.created).toBe(1);
  });
});
