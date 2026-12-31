import { useCallback, useRef, useState } from "react";
import { scrollIntoViewIfNeeded } from "./scroll";

/**
 * 1画面に複数の設問があるときの「いまの設問」。数字キーはこの設問に効き、↑↓で移る。
 * 選んだら、次のまだ答えていない設問へ移って見える位置まで送る。
 * @param count 設問の数
 * @param resetKey 問題が替わると変わる値(セットの ID など)。変わったら先頭の設問に戻る
 */
export function useQuestionCursor(count: number, resetKey = "") {
  const [state, setState] = useState({ key: resetKey, active: 0 });
  const elements = useRef<(HTMLElement | null)[]>([]);
  const current = state.key === resetKey ? Math.min(state.active, Math.max(0, count - 1)) : 0;
  const setActive = useCallback((active: number) => setState({ key: resetKey, active }), [resetKey]);

  const setElement = useCallback(
    (index: number) => (element: HTMLElement | null) => {
      elements.current[index] = element;
    },
    [],
  );

  const goTo = useCallback((index: number) => {
    setActive(index);
    scrollIntoViewIfNeeded(elements.current[index]);
  }, [setActive]);

  const move = (delta: -1 | 1) => goTo(Math.max(0, Math.min(count - 1, current + delta)));

  /**
   * 設問 index に答えた後に呼ぶ。後ろの未解答へ、無ければ前の未解答へ移る。全部答えたら index のまま
   * @param answered 答える前の「答えたか」の並び
   */
  const advance = (index: number, answered: boolean[]) => {
    const open = (i: number) => i !== index && !answered[i];
    const order = [...Array(count).keys()];
    const next = order.find((i) => i > index && open(i)) ?? order.find(open);
    if (next === undefined) setActive(index);
    else goTo(next);
  };

  return {
    active: current,
    move,
    advance,
    setActive,
    setElement,
    element: (index: number) => elements.current[index],
  };
}

/** いまの設問の枠の見た目(設問が2つ以上あるときだけ付ける)。scroll-mb は下端に固定したボタンの分 */
export const QUESTION_SCROLL_CLASS = "scroll-mt-4 scroll-mb-28";
export const ACTIVE_QUESTION_CLASS = "ring-2 ring-[#2463a8]/40";
