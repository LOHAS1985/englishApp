import { useEffect, useState } from "react";
import { fetchIdiomProgress, fetchWordbookSummary } from "../api/client";
import { QUESTION_COUNTS } from "../shared/questionCounts";

export interface ColorCounts {
  total: number;
  none: number;
  blue: number;
  yellow: number;
  red: number;
}

const n = (v: number) => v.toLocaleString("ja-JP");

/** 語数と、色ごとの個数(無色・青・黄・赤)を1行で出す。単語帳とイディオムのカードの要約 */
export function ColorSummary({ unit, counts }: { unit: string; counts: ColorCounts | null }) {
  if (!counts) return null;
  return (
    <span
      className="mt-0.5 block text-xs text-slate-700"
      aria-label={`${n(counts.total)}${unit}(無色 ${n(counts.none)}・青 ${n(counts.blue)}・黄 ${n(counts.yellow)}・赤 ${n(counts.red)})`}
    >
      {n(counts.total)}
      {unit}
      <span className="ml-2">
        ⚪{n(counts.none)} 🔵{n(counts.blue)} 🟡{n(counts.yellow)} 🔴{n(counts.red)}
      </span>
    </span>
  );
}

/** 単語帳の語数と色の個数(サーバーの登録を数える)。取れなければ何も出さない */
export function WordbookSummaryLine() {
  const [counts, setCounts] = useState<ColorCounts | null>(null);
  useEffect(() => {
    let alive = true;
    fetchWordbookSummary()
      .then((s) => alive && setCounts({ total: s.total, none: s.none, blue: s.blue, yellow: s.yellow, red: s.red }))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);
  return <ColorSummary unit="語" counts={counts} />;
}

/** イディオムの数は同梱の一覧から、色は利用者の記録(サーバー)から数える。色を取れなければ何も出さない */
export function IdiomSummaryLine() {
  const [counts, setCounts] = useState<ColorCounts | null>(null);
  useEffect(() => {
    let alive = true;
    fetchIdiomProgress()
      .then((rows) => {
        if (!alive) return;
        const colored = (color: string) => rows.filter((r) => r.color === color).length;
        const [blue, yellow, red] = [colored("BLUE"), colored("YELLOW"), colored("RED")];
        const total = QUESTION_COUNTS.idioms;
        setCounts({ total, none: Math.max(0, total - blue - yellow - red), blue, yellow, red });
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);
  return <ColorSummary unit="個" counts={counts} />;
}
