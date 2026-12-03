// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import SessionSummary from "./SessionSummary";

const tally = { answered: 5, correct: 4, seconds: 90 };
afterEach(cleanup);
const noop = () => undefined;

describe("SessionSummary", () => {
  it("獲得経験値を出す(レベルアップも)", () => {
    render(
      <SessionSummary tally={tally} xp={{ state: "done", gained: 42, level: 7, levelUp: true }} onContinue={noop} onHome={noop} />,
    );
    expect(screen.getByTestId("session-xp").textContent).toContain("+42 XP");
    expect(screen.getByTestId("session-xp").textContent).toContain("レベルアップ");
    expect(screen.getByText("80%")).toBeTruthy();
  });

  it("集計中・取得失敗の文言を出し、xp を渡さなければ枠を出さない", () => {
    const { rerender } = render(<SessionSummary tally={tally} xp={{ state: "loading" }} onContinue={noop} onHome={noop} />);
    expect(screen.getByTestId("session-xp").textContent).toContain("集計中");
    rerender(<SessionSummary tally={tally} xp={{ state: "failed" }} onContinue={noop} onHome={noop} />);
    expect(screen.getByTestId("session-xp").textContent).toContain("取得できませんでした");
    rerender(<SessionSummary tally={tally} onContinue={noop} onHome={noop} />);
    expect(screen.queryByTestId("session-xp")).toBeNull();
  });

  it("正誤のない練習は正答率を出さず、単位つきで回数を出す", () => {
    render(<SessionSummary tally={{ answered: 2, correct: 2, seconds: 30 }} outputUnit="回" onContinue={noop} onHome={noop} />);
    expect(screen.getByText("2回")).toBeTruthy();
    expect(screen.queryByText("正答率")).toBeNull();
  });
});
