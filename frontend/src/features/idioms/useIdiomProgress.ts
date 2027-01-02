import { useCallback, useRef, useState } from "react";
import { flushOutbox } from "../../api/outbox";
import { fetchIdiomProgress, setIdiomColor, setIdiomImportant, type IdiomColor } from "../../api/client";
import { applyAnswer, applyColor, applyImportant, todayJst, type ProgressMap } from "./idiomProgress";

/**
 * イディオムの色と復習の状態を、練習中の画面で持つ。取得に失敗しても練習は続けられる(全部無色として出す)。
 * 解答・色の変更は、画面の状態をすぐ更新し、色はサーバーへ裏で送る(解答の記録はサーバーが答えを受けたときに反映する)
 */
export function useIdiomProgress() {
  const ref = useRef<ProgressMap>(new Map());
  const [progress, setProgress] = useState<ProgressMap>(() => new Map());

  const set = useCallback((next: ProgressMap) => {
    ref.current = next;
    setProgress(next);
  }, []);

  /** 最初の出題の前に呼ぶ。取れなければ空のまま(戻り値は取れたか) */
  const load = useCallback(async () => {
    try {
      const rows = await fetchIdiomProgress();
      set(new Map(rows.map((r) => [r.idiomId, r])));
      return true;
    } catch {
      // サーバーが止まっていても練習は始められる
      return false;
    }
  }, [set]);

  const answered = useCallback((id: string, correct: boolean) => set(applyAnswer(ref.current, id, correct, todayJst())), [set]);

  const changeColor = useCallback(
    (id: string, color: IdiomColor) => {
      set(applyColor(ref.current, id, color));
      // 間違えた解答の記録(赤にする)が後から届いて、付けた色を上書きしないよう、送信待ちを先に送る
      flushOutbox()
        .then(() => setIdiomColor(id, color))
        .catch(() => undefined);
    },
    [set],
  );

  const changeImportant = useCallback(
    (id: string, important: boolean) => {
      set(applyImportant(ref.current, id, important));
      // 色と同じく、送信待ちの解答を先に送る(同じイディオムの行を同時に作らないように)
      flushOutbox()
        .then(() => setIdiomImportant(id, important))
        .catch(() => undefined);
    },
    [set],
  );

  return { progress, progressRef: ref, load, answered, changeColor, changeImportant };
}
