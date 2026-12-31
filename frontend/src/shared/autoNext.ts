import { useEffect, useRef, useSyncExternalStore } from "react";

/** 「正解したら自動で次へ」(最初はオフ)。端末ごとにブラウザへ保存し、ヘッダーのメニューとキー操作のヘルプで切り替える */
const KEY = "englishApp.autoNext";
/** 正解の表示と解説の頭を見られるだけ待つ */
export const AUTO_NEXT_DELAY_MS = 1200;

const listeners = new Set<() => void>();
/** localStorage が使えないときも、開いている間は切り替えられる */
let memory: boolean | null = null;

export function loadAutoNext(): boolean {
  try {
    return localStorage.getItem(KEY) === "1";
  } catch {
    return memory ?? false;
  }
}

export function saveAutoNext(on: boolean) {
  memory = on;
  try {
    localStorage.setItem(KEY, on ? "1" : "0");
  } catch {
    // 保存できなければ、次に開いたときは既定のオフ
  }
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useAutoNextSetting(): boolean {
  return useSyncExternalStore(subscribe, loadAutoNext);
}

/**
 * 正解を表示したら、少し待って次へ進む(設定がオンのときだけ)。
 * 待っている間にキーを押す・画面に触れる・スクロールしたら、解説を読みたいとみなして進まない。
 * @param correctResult 今の問題の「正解した」結果。不正解・未解答・終了後は null。同じ値の間は1回だけ動く
 */
export function useAutoNext(correctResult: object | null, next: () => void) {
  const enabled = useAutoNextSetting();
  const nextRef = useRef(next);
  useEffect(() => {
    nextRef.current = next;
  });
  useEffect(() => {
    if (!enabled || !correctResult) return;
    const events = ["keydown", "pointerdown", "wheel", "touchmove"] as const;
    const cancel = () => {
      window.clearTimeout(timer);
      events.forEach((name) => window.removeEventListener(name, cancel, true));
    };
    const timer = window.setTimeout(() => {
      cancel();
      nextRef.current();
    }, AUTO_NEXT_DELAY_MS);
    events.forEach((name) => window.addEventListener(name, cancel, true));
    return cancel;
    // 設定を途中で切り替えた分は、次の問題から効く(切り替えた瞬間に進まないように)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [correctResult]);
}
