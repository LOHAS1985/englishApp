import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { loadIdioms, type Idiom } from "../../api/client";
import Header from "../../shared/components/Header";
import { messageOf } from "../../shared/errorMessage";
import { LEVEL_LABELS } from "../wordbook/wordbookRules";
import IdiomExample from "./IdiomExample";
import { ALL, DIFFICULTIES, distinct, filterIdioms } from "./idiomRules";

/** イディオムの一覧。語句・意味で探せ、日本語訳は押すまで隠す。4択・穴埋めの練習へも進める */
export default function Idioms() {
  const [idioms, setIdioms] = useState<Idiom[] | null>(null);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [level, setLevel] = useState(ALL);
  const [category, setCategory] = useState(ALL);
  const [difficulty, setDifficulty] = useState<number | typeof ALL>(ALL);

  useEffect(() => {
    let cancelled = false;
    loadIdioms()
      .then((list) => !cancelled && setIdioms(list))
      .catch((e) => !cancelled && setError(messageOf(e, "イディオムの一覧を読み込めませんでした")));
    return () => {
      cancelled = true;
    };
  }, []);

  const shown = useMemo(
    () => (idioms ? filterIdioms(idioms, { query, level, category, difficulty }) : []),
    [idioms, query, level, category, difficulty],
  );
  const levels = useMemo(() => (idioms ? distinct(idioms, "level") : []), [idioms]);
  const categories = useMemo(() => (idioms ? distinct(idioms, "category") : []), [idioms]);

  return (
    <div className="min-h-screen bg-[#f0f2f5]">
      <Header />
      <div className="flex justify-center px-4 py-8 sm:px-5 sm:py-12">
        <div className="w-full max-w-[47.5rem] question-card bg-white border border-slate-200 rounded-md p-5 sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <h1 className="font-serif text-2xl text-slate-900">イディオム</h1>
            <div className="flex gap-2">
              <Link
                to="/vocab?topic=idiom"
                className="text-sm font-semibold text-white bg-[#16233d] rounded px-4 py-2 hover:bg-[#23365c] transition-colors"
              >
                4択で練習する
              </Link>
              <Link
                to="/idioms/fill"
                className="text-sm font-semibold text-white bg-[#16233d] rounded px-4 py-2 hover:bg-[#23365c] transition-colors"
              >
                穴埋めで練習する
              </Link>
            </div>
          </div>
          {error && <p className="text-sm text-[#c0392b] mb-4">{error}</p>}
          {!idioms && !error && <p className="text-sm text-slate-400">読み込み中…</p>}
          {idioms && (
            <>
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="語句・意味・例文で探す"
                aria-label="イディオムを探す"
                className="w-full border border-slate-300 rounded px-3 py-2 text-sm mb-3"
              />
              <div className="flex flex-wrap gap-2 mb-2" role="group" aria-label="試験・場面で絞る">
                <Chip label="すべて" active={level === ALL} onClick={() => setLevel(ALL)} />
                {levels.map((l) => (
                  <Chip key={l} label={l} active={level === l} onClick={() => setLevel(l)} />
                ))}
              </div>
              <div className="flex flex-wrap gap-2 mb-2" role="group" aria-label="種類で絞る">
                <Chip label="すべての種類" active={category === ALL} onClick={() => setCategory(ALL)} />
                {categories.map((c) => (
                  <Chip key={c} label={c} active={category === c} onClick={() => setCategory(c)} />
                ))}
              </div>
              <div className="flex flex-wrap gap-2 mb-4" role="group" aria-label="水準で絞る">
                <Chip label="すべての水準" active={difficulty === ALL} onClick={() => setDifficulty(ALL)} />
                {DIFFICULTIES.map((d) => (
                  <Chip key={d} label={LEVEL_LABELS[d]} active={difficulty === d} onClick={() => setDifficulty(d)} />
                ))}
              </div>
              <p className="text-xs text-slate-500 mb-3">
                {shown.length}件(全{idioms.length}件)
              </p>
              {shown.length === 0 && <p className="text-sm text-slate-500">条件に合うイディオムがありません。</p>}
              <ul className="divide-y divide-slate-100">
                {shown.map((idiom) => (
                  <IdiomRow key={idiom.id} idiom={idiom} />
                ))}
              </ul>
            </>
          )}
          <p className="mt-10 text-xs text-slate-400">
            <Link to="/" className="underline">
              ホームに戻る
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}

function Chip({ label, active, onClick }: { label: string; active: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`text-xs rounded-full border px-3 py-1 transition-colors ${
        active ? "bg-[#16233d] text-white border-[#16233d]" : "bg-white text-slate-700 border-slate-300 hover:bg-slate-50"
      }`}
    >
      {label}
    </button>
  );
}

function IdiomRow({ idiom }: { idiom: Idiom }) {
  const [showJa, setShowJa] = useState(false);
  return (
    <li className="py-3">
      <p className="flex flex-wrap items-baseline gap-x-3">
        <span className="font-semibold text-slate-900">{idiom.phrase}</span>
        <span className="text-sm text-slate-700">{idiom.meaningJa}</span>
      </p>
      <IdiomExample example={idiom.example} className="text-sm text-slate-600 mt-1" />
      {showJa ? (
        <p className="text-sm text-slate-500 mt-1">{idiom.exampleJa}</p>
      ) : (
        <button type="button" onClick={() => setShowJa(true)} className="mt-1 text-xs text-[#2463a8] hover:underline">
          訳を見る
        </button>
      )}
      <p className="mt-1 text-xs text-slate-400">
        {idiom.category}・{idiom.level}・{LEVEL_LABELS[idiom.difficulty]}
      </p>
    </li>
  );
}
