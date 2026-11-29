// @vitest-environment jsdom
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import SetTimer from "./SetTimer";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("制限時間の表示", () => {
  it("残り時間を数え、制限を過ぎると超過に変わる(止めない)", () => {
    vi.useFakeTimers();
    render(<SetTimer limitSeconds={90} startedAt={Date.now()} />);
    expect(screen.getByRole("timer").textContent).toContain("残り 1:30");

    act(() => {
      vi.advanceTimersByTime(60_000);
    });
    expect(screen.getByRole("timer").textContent).toContain("残り 0:30");

    act(() => {
      vi.advanceTimersByTime(45_000);
    });
    expect(screen.getByRole("timer").textContent).toContain("超過 0:15");
  });
});
