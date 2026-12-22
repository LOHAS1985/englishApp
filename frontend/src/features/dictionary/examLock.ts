/** 模試の実施中は、本番と同じ条件にするために右下の辞書を隠す */
import { useEffect, useSyncExternalStore } from "react";

let locks = 0;
const listeners = new Set<() => void>();

function change(delta: number) {
  locks += delta;
  listeners.forEach((listener) => listener());
}

/** active の間(と画面が開いている間)、辞書を隠す */
export function useExamLock(active: boolean) {
  useEffect(() => {
    if (!active) return;
    change(1);
    return () => change(-1);
  }, [active]);
}

export function useExamLocked(): boolean {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => locks > 0,
  );
}
