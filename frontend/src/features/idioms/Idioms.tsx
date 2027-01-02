import { useEffect, useMemo, useState } from "react";
import { fetchIdiomHistory, fetchIdiomProgress, loadIdioms, type Idiom, type IdiomHistoryItem } from "../../api/client";
import FeatureShell from "../../shared/components/FeatureShell";
import PracticeMenu from "../wordbook/PracticeMenu";
import { summarize, todayJst, type ProgressMap } from "./idiomProgress";

const QUIZZES = [
  { label: "4択", path: "/idioms/choice", importantPath: "/idioms/choice?only=important" },
  { label: "穴埋め", path: "/idioms/fill", importantPath: "/idioms/fill?only=important" },
];

/** イディオムのメニュー(単語帳のメニューと同じ作り)。集計・今日の復習・練習・一覧・最近の解答 */
export default function Idioms() {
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
    <FeatureShell title="イディオム" summary={summary && `登録 ${summary.total} 個`}>
      <PracticeMenu counts={summary} important={summary?.important ?? 0} quizzes={QUIZZES} listPath="/idioms/list">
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
      </PracticeMenu>
    </FeatureShell>
  );
}
