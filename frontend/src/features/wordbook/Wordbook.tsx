import { useEffect, useState } from "react";
import {
  fetchWordbookHistory,
  fetchWordbookSummary,
  type WordbookHistoryItem,
  type WordbookSummary,
} from "../../api/client";
import FeatureShell from "../../shared/components/FeatureShell";
import PracticeMenu from "./PracticeMenu";

const QUIZZES = (["choice", "fill"] as const).map((type) => ({
  label: type === "choice" ? "4択" : "穴埋め",
  path: `/wordbook/quiz?type=${type}`,
  importantPath: `/wordbook/quiz?type=${type}&only=important`,
}));

/** 単語帳のメニュー。どの試験にも属さない独立した機能 */
export default function Wordbook() {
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
    <FeatureShell title="単語帳" summary={summary && `登録 ${summary.total} 語`}>
      {summary && summary.pendingTranslation > 0 && (
        <p className="text-sm text-slate-500 mb-4">訳を調査中の語 {summary.pendingTranslation} 語(訳が揃うまで出題しません)</p>
      )}
      <PracticeMenu counts={summary} important={summary?.important ?? 0} quizzes={QUIZZES} listPath="/wordbook/list">
        {history.length === 0 && <p className="text-sm text-slate-500">まだ記録がありません。</p>}
        <ul className="space-y-2">
          {history.map((item, i) => (
            <li key={`${item.wordId}-${i}`} className="flex items-center gap-3 text-sm">
              <span className={item.correct ? "text-[#6a8a3e]" : "text-[#c0392b]"}>{item.correct ? "○" : "×"}</span>
              <span className="font-semibold">{item.word}</span>
              <span className="ml-auto text-slate-400">{new Date(item.createdAt).toLocaleString("ja-JP")}</span>
            </li>
          ))}
        </ul>
      </PracticeMenu>
    </FeatureShell>
  );
}
