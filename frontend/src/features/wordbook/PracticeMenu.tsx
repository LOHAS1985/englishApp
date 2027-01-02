import { useState, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";

export interface PracticeCounts {
  none: number;
  blue: number;
  yellow: number;
  red: number;
  due: number;
  unseen: number;
}

/** 色の帯と内訳の並び(無色・青・黄・赤) */
const COLORS = [
  { key: "none", label: "無色", bar: "bg-slate-200", dot: "bg-white border-slate-400" },
  { key: "blue", label: "青", bar: "bg-[#2463a8]", dot: "bg-[#2463a8] border-[#2463a8]" },
  { key: "yellow", label: "黄", bar: "bg-[#e6b800]", dot: "bg-[#e6b800] border-[#e6b800]" },
  { key: "red", label: "赤", bar: "bg-[#c0392b]", dot: "bg-[#c0392b] border-[#c0392b]" },
] as const;

const BUTTON =
  "rounded-lg bg-white border border-slate-200 shadow-sm p-4 text-center font-semibold text-slate-900 hover:bg-slate-100 disabled:opacity-40 disabled:pointer-events-none transition-colors";

/**
 * 単語帳・イディオムのメニュー。今日の復習と未学習 → 色の内訳の帯 → 「すべて / ★ 重要語句」の切り替えと
 * 4択・穴埋め → 一覧 → 最近の解答(畳んでおく)
 */
export default function PracticeMenu({
  counts,
  important,
  quizzes,
  listPath,
  children,
}: {
  counts: PracticeCounts | null;
  /** 重要語句に指定した数 */
  important: number;
  quizzes: { label: string; path: string; importantPath: string }[];
  listPath: string;
  /** 最近の解答 */
  children: ReactNode;
}) {
  const navigate = useNavigate();
  const [importantOnly, setImportantOnly] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const none = importantOnly && important === 0;
  const total = counts ? COLORS.reduce((sum, c) => sum + counts[c.key], 0) : 0;

  return (
    <>
      {counts && (
        <>
          <div className="grid grid-cols-2 gap-3 mb-3 text-center">
            <Tile label="今日の復習" value={counts.due} />
            <Tile label="未学習" value={counts.unseen} />
          </div>
          <div aria-hidden className="flex h-2 overflow-hidden rounded-full bg-slate-100">
            {COLORS.map((c) => (
              <div key={c.key} className={c.bar} style={{ width: `${total ? (counts[c.key] / total) * 100 : 0}%` }} />
            ))}
          </div>
          <ul className="mt-2 mb-5 flex flex-wrap gap-x-4 text-sm text-slate-600">
            {COLORS.map((c) => (
              <li key={c.key} className="flex items-center gap-1">
                <span aria-hidden className={`h-3 w-3 rounded-full border ${c.dot}`} />
                <span className="sr-only">{c.label}</span>
                {counts[c.key]}
              </li>
            ))}
          </ul>
        </>
      )}

      <div role="group" aria-label="出題する範囲" className="mb-3 flex justify-center gap-2">
        {[false, true].map((only) => (
          <button
            key={String(only)}
            type="button"
            aria-pressed={importantOnly === only}
            onClick={() => setImportantOnly(only)}
            className={`text-sm rounded-full border px-4 py-1 transition-colors ${
              importantOnly === only ? "border-slate-900 bg-slate-900 text-white" : "border-slate-300 hover:bg-slate-100"
            }`}
          >
            {only ? `★ 重要語句 ${important}` : "すべて"}
          </button>
        ))}
      </div>
      {none && <p className="mb-2 text-center text-sm text-slate-500">まだ指定がありません</p>}
      <div className="grid grid-cols-2 gap-3 mb-3">
        {quizzes.map((quiz) => (
          <button
            key={quiz.label}
            type="button"
            disabled={none}
            onClick={() => navigate(importantOnly ? quiz.importantPath : quiz.path)}
            className={BUTTON}
          >
            {quiz.label}
          </button>
        ))}
      </div>
      <button type="button" onClick={() => navigate(listPath)} className={`${BUTTON} mb-6 w-full`}>
        一覧
      </button>

      <section>
        <button
          type="button"
          aria-expanded={showHistory}
          onClick={() => setShowHistory((v) => !v)}
          className="mb-3 text-sm font-semibold text-slate-700"
        >
          最近の解答 {showHistory ? "▴" : "▾"}
        </button>
        {showHistory && children}
      </section>
    </>
  );
}

function Tile({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-lg bg-white border border-slate-200 py-3">
      <p className="text-3xl font-semibold">{value}</p>
      <p className="text-xs text-slate-500">{label}</p>
    </div>
  );
}
