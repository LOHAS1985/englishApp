import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { fetchLevel, type LevelSummary } from "../../api/client";
import { levelProgress, levelXp } from "./levelProgress";

/** ヘッダーに出す現在のレベルと、今のレベルでの経験値(分子/分母)とメータ。押すとマイページのレベル欄へ */
export default function LevelBadge() {
  const [level, setLevel] = useState<LevelSummary | null>(null);

  useEffect(() => {
    // 画面を移るたびに取り直し、解答した分の経験値を反映する(失敗してもヘッダーは表示する)
    // ヘッダーの表示。画面は待たないので、遅くても起動中の通知を出さない
    fetchLevel({ background: true })
      .then(setLevel)
      .catch(() => setLevel(null));
  }, []);

  // サーバーの起動待ちの間も、マイページへの入口として残す
  if (!level) {
    return (
      <Link to="/mypage" className="rounded px-2 py-1 font-mono text-sm text-white/80 hover:bg-white/10">
        Lv.…
      </Link>
    );
  }

  const xp = levelXp(level);
  return (
    <Link
      to="/mypage"
      className="flex flex-col items-end rounded px-2 py-1 leading-tight text-white hover:bg-white/10 transition-colors"
      title={`累計 ${level.totalXp.toLocaleString()} XP`}
    >
      <span className="font-mono text-sm font-semibold">Lv.{level.level}</span>
      <span className="font-mono text-xs text-white/80 whitespace-nowrap">
        {xp === null ? "MAX" : `${xp.current.toLocaleString()} / ${xp.needed.toLocaleString()} XP`}
      </span>
      <span
        role="progressbar"
        aria-label="次のレベルまでの経験値"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(levelProgress(level) * 100)}
        className="mt-0.5 block h-1 w-full overflow-hidden rounded"
        style={{ backgroundColor: "rgba(255,255,255,0.25)" }}
      >
        <span className="block h-1 rounded bg-[#8fae4e]" style={{ width: `${levelProgress(level) * 100}%` }} />
      </span>
    </Link>
  );
}
