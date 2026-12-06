import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { fetchIdiomProgress, loadIdioms, setIdiomColor, type Idiom, type IdiomColor } from "../../api/client";
import Header from "../../shared/components/Header";
import { messageOf } from "../../shared/errorMessage";
import { LEVEL_LABELS } from "../wordbook/wordbookRules";
import ColorButtons from "../wordbook/ColorButtons";
import { COLOR_LABELS, COLOR_ORDER } from "../wordbook/wordbookRules";
import IdiomExample from "./IdiomExample";
import { applyColor, colorOf, type ProgressMap } from "./idiomProgress";
import { ALL, DIFFICULTIES, distinct, filterIdioms } from "./idiomRules";

/** イディオムの一覧。語句・意味で探せ、日本語訳は押すまで隠す。4択・穴埋めの練習へも進める */
export default function Idioms() {
  const [idioms, setIdioms] = useState<Idiom[] | null>(null);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [level, setLevel] = useState(ALL);
  const [category, setCategory] = useState(ALL);
  const [difficulty, setDifficulty] = useState<number | typeof ALL>(ALL);
  /** 色の絞り込み(ALL=絞らない) */
  const [color, setColor] = useState<IdiomColor | typeof ALL>(ALL);
  const [progress, setProgress] = useState<ProgressMap>(new Map());

  // 色は取れなくても一覧は見られる(全部無色として出す)
  useEffect(() => {
    let cancelled = false;
    fetchIdiomProgress()
      .then((rows) => !cancelled && setProgress(new Map(rows.map((r) => [r.idiomId, r]))))
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  const changeColor = (id: string, next: IdiomColor) => {
    setProgress((p) => applyColor(p, id, next));
    setIdiomColor(id, next).catch(() => undefined);
  };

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
    () =>
      (idioms ? filterIdioms(idioms, { query, level, category, difficulty }) : []).filter(
        (i) => color === ALL || colorOf(progress, i.id) === color,
      ),
    [idioms, query, level, category, difficulty, color, progress],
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
                to="/idioms/choice"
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
              <div className="flex flex-wrap gap-2 mb-4" role="group" aria-label="色で絞る">
                <Chip label="すべての色" active={color === ALL} onClick={() => setColor(ALL)} />
                {COLOR_ORDER.map((c) => (
                  <Chip key={c} label={COLOR_LABELS[c]} active={color === c} onClick={() => setColor(c)} />
                ))}
              </div>
              <p className="text-xs text-slate-500 mb-3">
                {shown.length}件(全{idioms.length}件)
              </p>
              {shown.length === 0 && <p className="text-sm text-slate-500">条件に合うイディオムがありません。</p>}
              <ul className="divide-y divide-slate-100">
                {shown.map((idiom) => (
                  <IdiomRow
                    key={idiom.id}
                    idiom={idiom}
                    color={colorOf(progress, idiom.id)}
                    onColorChange={(c) => changeColor(idiom.id, c)}
                  />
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

function IdiomRow({ idiom, color, onColorChange }: { idiom: Idiom; color: IdiomColor; onColorChange: (c: IdiomColor) => void }) {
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
      <div className="mt-2">
        <ColorButtons value={color} onChange={onColorChange} />
      </div>
      <p className="mt-1 text-xs text-slate-400">
        {idiom.category}・{idiom.level}・{LEVEL_LABELS[idiom.difficulty]}
      </p>
    </li>
  );
}
