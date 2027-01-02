import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  fetchWordbookHistory,
  fetchWordbookSummary,
  type WordbookHistoryItem,
  type WordbookSummary,
} from "../../api/client";
import FeatureShell from "../../shared/components/FeatureShell";

const MENU = [
  { label: "4択", path: "/wordbook/quiz?type=choice" },
  { label: "穴埋め", path: "/wordbook/quiz?type=fill" },
  { label: "一覧", path: "/wordbook/list" },
];

const IMPORTANT_MENU = [
  { label: "4択", path: "/wordbook/quiz?type=choice&only=important" },
  { label: "穴埋め", path: "/wordbook/quiz?type=fill&only=important" },
];

/** 単語帳のメニュー。どの試験にも属さない独立した機能 */
export default function Wordbook() {
  const navigate = useNavigate();
  const [summary, setSummary] = useState<WordbookSummary | null>(null);
  const [history, setHistory] = useState<WordbookHistoryItem[]>([]);

  useEffect(() => {
    fetchWordbookSummary()
      .then(setSummary)
      .catch(() => setSummary(null));
    fetchWordbookHistory()
      .then((items) => setHistory(items.slice(0, 10)))
      .catch(() => setHistory([]));
  }, []);

  return (
    <FeatureShell title="単語帳">

        {summary && (
          <div className="grid grid-cols-5 gap-3 mb-4 text-center">
            <Stat label="登録" value={summary.total} />
            <Stat label="無色" value={summary.none} />
            <Stat label="青" value={summary.blue} />
            <Stat label="黄" value={summary.yellow} />
            <Stat label="赤" value={summary.red} />
          </div>
        )}
        {summary && summary.pendingTranslation > 0 && (
          <p className="text-sm text-slate-500 mb-4">訳を調査中の語 {summary.pendingTranslation} 語(訳が揃うまで出題しません)</p>
        )}
        {summary && (
          <p className="text-sm text-slate-700 mb-6">
            今日の復習 <span className="font-semibold">{summary.due}</span> 語・まだ出していない語{" "}
            <span className="font-semibold">{summary.unseen}</span> 語
          </p>
        )}

        <div className="grid grid-cols-1 gap-3 mb-8">
          {MENU.map((item) => (
            <button
              key={item.path}
              onClick={() => navigate(item.path)}
              className="text-left rounded-lg bg-white border border-slate-200 shadow-sm p-5 hover:bg-slate-100 transition-colors flex items-center justify-between gap-3"
            >
              <span className="text-lg font-semibold text-slate-900">{item.label}</span>
              <span className="text-slate-500">→</span>
            </button>
          ))}
        </div>

        <section className="mb-8" aria-labelledby="important-heading">
          <h2 id="important-heading" className="font-bold text-lg mb-1">
            ★ 重要語句だけを解く
          </h2>
          <p className="text-sm text-slate-500 mb-3">
            {(summary?.important ?? 0) > 0
              ? `指定した重要語句 ${summary?.important} 語から出題します`
              : "一覧か解答後の画面で「重要語句にする」を押すと、ここで解けます"}
          </p>
          <div className="grid grid-cols-2 gap-3">
            {IMPORTANT_MENU.map((item) => (
              <button
                key={item.path}
                aria-label={`重要語句の${item.label}`}
                disabled={(summary?.important ?? 0) === 0}
                onClick={() => navigate(item.path)}
                className="rounded-lg bg-white border border-slate-200 shadow-sm p-4 font-semibold text-slate-900 hover:bg-slate-100 disabled:opacity-40 disabled:pointer-events-none transition-colors"
              >
                {item.label}
              </button>
            ))}
          </div>
        </section>

        <section>
          <h2 className="font-bold text-lg mb-3">最近の解答</h2>
          {history.length === 0 && <p className="text-sm text-slate-500">まだ記録がありません。</p>}
          <ul className="space-y-2">
            {history.map((item, i) => (
              <li key={`${item.wordId}-${i}`} className="flex items-center gap-3 text-sm">
                <span className={item.correct ? "text-[#6a8a3e]" : "text-[#c0392b]"}>
                  {item.correct ? "○" : "×"}
                </span>
                <span className="font-semibold">{item.word}</span>
                <span className="ml-auto text-slate-400">{new Date(item.createdAt).toLocaleString("ja-JP")}</span>
              </li>
            ))}
          </ul>
        </section>
    </FeatureShell>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-lg bg-white border border-slate-200 py-3">
      <p className="text-xs text-slate-500">{label}</p>
      <p className="text-xl font-semibold">{value}</p>
    </div>
  );
}
