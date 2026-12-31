// @vitest-environment jsdom
import { renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { choiceIndexFromKey, useQuizKeys, type QuizKeyActions } from "./quizKeys";

describe("choiceIndexFromKey", () => {
  it("数字と英字のどちらでも同じ選択肢を指す", () => {
    expect(choiceIndexFromKey("1", 4)).toBe(0);
    expect(choiceIndexFromKey("a", 4)).toBe(0);
    expect(choiceIndexFromKey("A", 4)).toBe(0);
    expect(choiceIndexFromKey("4", 4)).toBe(3);
    expect(choiceIndexFromKey("d", 4)).toBe(3);
  });

  it("選択肢の数を超えるキー・選択肢でないキーは無視する", () => {
    expect(choiceIndexFromKey("5", 4)).toBeNull();
    expect(choiceIndexFromKey("e", 4)).toBeNull();
    expect(choiceIndexFromKey("0", 4)).toBeNull();
    expect(choiceIndexFromKey("Enter", 4)).toBeNull();
    expect(choiceIndexFromKey(" ", 4)).toBeNull();
    expect(choiceIndexFromKey("ArrowDown", 4)).toBeNull();
  });

  it("3択(TOEIC Part 2)では C までが有効", () => {
    expect(choiceIndexFromKey("c", 3)).toBe(2);
    expect(choiceIndexFromKey("d", 3)).toBeNull();
  });
});

describe("useQuizKeys", () => {
  afterEach(() => {
    document.body.innerHTML = "";
  });

  const press = (key: string, target: Element = document.body) => {
    const event = new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true });
    target.dispatchEvent(event);
    return event;
  };
  const setup = (actions: QuizKeyActions) => renderHook(() => useQuizKeys(true, { current: actions }));

  it("ボタンにフォーカスがあっても、Enter は解答・次へになる(ヘッダーやダイアログの中は除く)", () => {
    const onEnter = vi.fn();
    const hook = setup({ onEnter });
    document.body.innerHTML = '<button id="play">play</button><div role="dialog"><button id="close">x</button></div>';

    expect(press("Enter", document.getElementById("play")!).defaultPrevented).toBe(true);
    press("Enter", document.getElementById("close")!);

    expect(onEnter).toHaveBeenCalledTimes(1);
    hook.unmount();
  });

  it("P・E などは、操作があるときだけ効き、選択肢には渡さない", () => {
    const onPlay = vi.fn();
    const onChoice = vi.fn();
    const hook = setup({ onPlay, onChoice });

    press("p");
    expect(press("e").defaultPrevented).toBe(false);

    expect(onPlay).toHaveBeenCalledTimes(1);
    expect(onChoice).not.toHaveBeenCalled();
    hook.unmount();
  });

  it("onMove が false を返したら、矢印キーはページのスクロールに任せる", () => {
    const hook = setup({ onMove: () => false });
    expect(press("ArrowDown").defaultPrevented).toBe(false);
    hook.unmount();
  });
});
