import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { fetchIdiomHistory, fetchIdiomProgress, loadIdioms, type Idiom, type IdiomHistoryItem } from "../../api/client";
import Header from "../../shared/components/Header";
import { summarize, todayJst, type ProgressMap } from "./idiomProgress";

const MENU = [
  { label: "4択", path: "/idioms/choice" },
  { label: "穴埋め", path: "/idioms/fill" },
  { label: "一覧", path: "/idioms/list" },
];

/** イディオムのメニュー(単語帳のメニューと同じ作り)。集計・今日の復習・練習・一覧・最近の解答 */
export default function Idioms() {
  const navigate = useNavigate();
  const [idioms, setIdioms] = useState<Idiom[]>([]);
  const [progress, setProgress] = useState<ProgressMap | null>(null);
  const [history, setHistory] = useState<IdiomHistoryItem[]>([]);

  useEffect(() => {
    let cancelled = false;
    loadIdioms()
      .then((list) => !cancelled && setIdioms(list))
      .catch(() => undefined);
    fetchIdiomProgress()
      .then((rows) => !cancelled && setProgress(new Map(rows.map((r) => [r.idiomId, r]))))
      .catch(() => undefined);
    fetchIdiomHistory()
      .then((items) => !cancelled && setHistory(items.slice(0, 10)))
      .catch(() => !cancelled && setHistory([]));
    return () => {
      cancelled = true;
    };
  }, []);

  // 色・記録が取れなければ集計は出さない(一覧・練習へは進める)
  const summary = useMemo(
    () => (progress && idioms.length > 0 ? summarize(idioms, progress, todayJst()) : null),
    [idioms, progress],
  );

  return (
    <div className="min-h-screen bg-[#f0f2f5] text-slate-900">
      <Header />
      <div className="max-w-[840px] mx-auto px-5 py-10">
        <button onClick={() => navigate("/")} className="text-sm text-[#2463a8] hover:underline mb-4">
          ← ホームへ戻る
        </button>
        <h1 className="font-bold text-2xl mb-6">イディオム</h1>

        {summary && (
          <div className="grid grid-cols-5 gap-3 mb-4 text-center">
            <Stat label="登録" value={summary.total} />
            <Stat label="無色" value={summary.none} />
            <Stat label="青" value={summary.blue} />
            <Stat label="黄" value={summary.yellow} />
            <Stat label="赤" value={summary.red} />
          </div>
        )}
        {summary && (
          <p className="text-sm text-slate-700 mb-6">
            今日の復習 <span className="font-semibold">{summary.due}</span> 個・まだ出していないイディオム{" "}
            <span className="font-semibold">{summary.unseen}</span> 個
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

        <section>
          <h2 className="font-bold text-lg mb-3">最近の解答</h2>
          {history.length === 0 && <p className="text-sm text-slate-500">まだ記録がありません。</p>}
          <ul className="space-y-2">
            {history.map((item, i) => (
              <li key={`${item.idiomId}-${i}`} className="flex items-center gap-3 text-sm">
                <span className={item.correct ? "text-[#6a8a3e]" : "text-[#c0392b]"}>{item.correct ? "○" : "×"}</span>
                <span className="font-semibold">{item.phrase}</span>
                <span className="ml-auto text-slate-400">{new Date(item.createdAt).toLocaleString("ja-JP")}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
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
