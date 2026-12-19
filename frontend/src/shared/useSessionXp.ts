import { useCallback, useEffect, useRef, useState } from "react";
import { fetchLevel } from "../api/progress";
import { flushOutbox } from "../api/outbox";

/** 経験値の取得状態。loading=集計中、null=取得できなかった(サーバー停止中など) */
export type XpGain = { state: "none" } | { state: "loading" } | { state: "done"; gained: number; level: number; levelUp: boolean } | { state: "failed" };

/**
 * 練習中に増えた経験値。画面を開いたときの累計経験値を覚えておき、「終了する」で
 * 送信待ちの解答を送り終えてから累計を取り直し、差を出す(同じ日の解き直し・ボーナス・倍率も含めた実際の増加分)。
 * 取得に失敗しても練習は止めない(まとめには「取得できませんでした」と出す)。
 */
export function useSessionXp() {
  const baseline = useRef<{ xp: number; level: number } | null>(null);
  const [gain, setGain] = useState<XpGain>({ state: "none" });

  useEffect(() => {
    let cancelled = false;
    // 学習を始めたときの経験値。画面は待たないので、遅くても起動中の通知を出さない
    fetchLevel({ background: true })
      .then((l) => {
        if (!cancelled) baseline.current = { xp: l.totalXp, level: l.level };
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  /** 終了時に呼ぶ。集計して gain を更新する */
  const measure = useCallback(async () => {
    setGain({ state: "loading" });
    try {
      await flushOutbox();
      const now = await fetchLevel();
      const base = baseline.current;
      if (!base) {
        setGain({ state: "failed" });
        return;
      }
      setGain({
        state: "done",
        gained: Math.max(0, now.totalXp - base.xp),
        level: now.level,
        levelUp: now.level > base.level,
      });
      // 続けて練習する場合に備え、基準を今の値に進める
      baseline.current = { xp: now.totalXp, level: now.level };
    } catch {
      setGain({ state: "failed" });
    }
  }, []);

  return { gain, measure };
}
