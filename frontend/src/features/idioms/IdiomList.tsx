import { useEffect, useMemo, useState } from "react";
import {
  fetchIdiomProgress,
  loadIdioms,
  setIdiomColor,
  setIdiomImportant,
  type Idiom,
  type IdiomColor,
} from "../../api/client";
import FeatureShell from "../../shared/components/FeatureShell";
import { messageOf } from "../../shared/errorMessage";
import ColorButtons from "../wordbook/ColorButtons";
import ImportantStar from "../wordbook/ImportantStar";
import PronounceButton from "../wordbook/PronounceButton";
import { COLOR_LABELS, COLOR_ORDER, FILTER_LABELS, LEVEL_LABELS, PAGE_SIZE, SORT_LABELS, dueLabel } from "../wordbook/wordbookRules";
import IdiomCandidates from "./IdiomCandidates";
import IdiomExample from "./IdiomExample";
import { applyColor, applyImportant, colorOf, isImportant, todayJst, type ProgressMap } from "./idiomProgress";
import {
  ALL,
  DIFFICULTIES,
  distinct,
  filterIdioms,
  matchesIdiomFilter,
  plainExample,
  sortIdioms,
  type IdiomFilter,
  type IdiomSort,
} from "./idiomRules";

const FILTERS: IdiomFilter[] = ["ALL", "IMPORTANT", "DUE", "UNSEEN", ...COLOR_ORDER];
const SORTS = Object.keys(SORT_LABELS) as IdiomSort[];

const filterLabel = (f: IdiomFilter) =>
  f === "ALL" || f === "IMPORTANT" || f === "DUE" || f === "UNSEEN" ? FILTER_LABELS[f] : COLOR_LABELS[f];

/**
 * イディオムの一覧(単語帳の一覧と同じ作り)。重要語句・色・今日の復習・未学習で絞り込み、検索(語句・意味・例文)、
 * 試験・場面、種類、水準の絞り込み、並べ替え、色の付け替えができる。50個ずつ出す。
 */
export default function IdiomList() {
  const [idioms, setIdioms] = useState<Idiom[] | null>(null);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState<IdiomFilter>("ALL");
  const [query, setQuery] = useState("");
  const [level, setLevel] = useState<string>(ALL);
  const [category, setCategory] = useState<string>(ALL);
  const [difficulty, setDifficulty] = useState<number | typeof ALL>(ALL);
  const [sort, setSort] = useState<IdiomSort>("ADDED");
  const [visible, setVisible] = useState(PAGE_SIZE);
  const [progress, setProgress] = useState<ProgressMap>(new Map());
  const [notice, setNotice] = useState("");
  const [showCandidates, setShowCandidates] = useState(false);

  const today = useMemo(() => todayJst(), []);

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

  useEffect(() => {
    let cancelled = false;
    loadIdioms()
      .then((list) => !cancelled && setIdioms(list))
      .catch((e) => !cancelled && setError(messageOf(e, "イディオムの一覧を読み込めませんでした")));
    return () => {
      cancelled = true;
    };
  }, []);

  const changeColor = (id: string, next: IdiomColor) => {
    const previous = colorOf(progress, id);
    if (previous === next) return;
    setProgress((p) => applyColor(p, id, next));
    // 保存できなかったら、元の色に戻す
    setIdiomColor(id, next).catch((e) => {
      setProgress((p) => applyColor(p, id, previous));
      setNotice(messageOf(e, "色の変更に失敗しました"));
    });
  };

  const changeImportant = (id: string, important: boolean) => {
    setProgress((p) => applyImportant(p, id, important));
    setIdiomImportant(id, important).catch((e) => {
      setProgress((p) => applyImportant(p, id, !important));
      setNotice(messageOf(e, "重要語句の変更に失敗しました"));
    });
  };

  const matched = useMemo(
    () =>
      sortIdioms(
        filterIdioms(idioms ?? [], { query, level, category, difficulty }).filter((i) =>
          matchesIdiomFilter(progress.get(i.id), filter, today),
        ),
        progress,
        sort,
      ),
    [idioms, query, level, category, difficulty, filter, progress, sort, today],
  );
  const shown = matched.slice(0, visible);
  const levels = useMemo(() => (idioms ? distinct(idioms, "level") : []), [idioms]);
  const categories = useMemo(() => (idioms ? distinct(idioms, "category") : []), [idioms]);
  const countOf = (f: IdiomFilter) => (idioms ?? []).filter((i) => matchesIdiomFilter(progress.get(i.id), f, today)).length;

  // 絞り込み・検索・並べ替えを変えたら、先頭の50個から見直す
  const resetPage = () => setVisible(PAGE_SIZE);
  const selectClass = "border border-slate-300 rounded px-3 py-2 text-sm bg-white";

  return (
    <FeatureShell title="イディオム一覧" back={{ to: "/idioms", label: "イディオム" }}>

        {/* 開いたときだけサーバーから候補を読む */}
        <div className="mb-4">
          <button
            type="button"
            onClick={() => setShowCandidates((v) => !v)}
            aria-expanded={showCandidates}
            className="rounded border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-100 transition-colors"
          >
            追加候補 {showCandidates ? "▲" : "▼"}
          </button>
          {showCandidates && (
            <div className="mt-2 rounded-lg border border-slate-200 bg-white p-4">
              <IdiomCandidates />
            </div>
          )}
        </div>

        <div className="flex flex-wrap gap-2 mb-4">
          {FILTERS.map((f) => (
            <button
              key={f}
              onClick={() => {
                setFilter(f);
                resetPage();
              }}
              aria-pressed={filter === f}
              className={`text-sm rounded-full border px-3 py-1 transition-colors ${
                filter === f ? "border-slate-900 bg-slate-900 text-white" : "border-slate-300 hover:bg-slate-100"
              }`}
            >
              {filterLabel(f)} {countOf(f)}
            </button>
          ))}
        </div>
        <div className="flex flex-col sm:flex-row sm:flex-wrap gap-3 mb-6">
          <input
            type="search"
            aria-label="検索"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              resetPage();
            }}
            placeholder="語句・意味・例文で検索"
            className="flex-1 min-w-[12rem] border border-slate-300 rounded px-3 py-2 text-sm"
          />
          <select
            aria-label="試験・場面"
            value={level}
            onChange={(e) => {
              setLevel(e.target.value);
              resetPage();
            }}
            className={selectClass}
          >
            <option value={ALL}>すべての試験・場面</option>
            {levels.map((l) => (
              <option key={l} value={l}>
                {l}
              </option>
            ))}
          </select>
          <select
            aria-label="種類"
            value={category}
            onChange={(e) => {
              setCategory(e.target.value);
              resetPage();
            }}
            className={selectClass}
          >
            <option value={ALL}>すべての種類</option>
            {categories.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <select
            aria-label="レベル"
            value={String(difficulty)}
            onChange={(e) => {
              setDifficulty(e.target.value === ALL ? ALL : Number(e.target.value));
              resetPage();
            }}
            className={selectClass}
          >
            <option value={ALL}>すべてのレベル</option>
            {DIFFICULTIES.map((d) => (
              <option key={d} value={String(d)}>
                {LEVEL_LABELS[d]}
              </option>
            ))}
          </select>
          <select
            aria-label="並べ替え"
            value={sort}
            onChange={(e) => {
              setSort(e.target.value as IdiomSort);
              resetPage();
            }}
            className={selectClass}
          >
            {SORTS.map((s) => (
              <option key={s} value={s}>
                {SORT_LABELS[s]}
              </option>
            ))}
          </select>
        </div>
        {notice && <p className="text-sm text-slate-600 mb-3">{notice}</p>}

        {!idioms && !error && <p className="text-sm text-slate-400">読み込み中…</p>}
        {error && <p className="text-sm text-[#c0392b]">{error}</p>}
        {idioms && matched.length === 0 && <p className="text-sm text-slate-500">条件に合うイディオムがありません。</p>}

        <ul className="space-y-3">
          {shown.map((idiom) => (
            <IdiomRow
              key={idiom.id}
              idiom={idiom}
              progress={progress}
              today={today}
              onChangeColor={(c) => changeColor(idiom.id, c)}
              onChangeImportant={(important) => changeImportant(idiom.id, important)}
            />
          ))}
        </ul>

        {matched.length > shown.length && (
          <button
            onClick={() => setVisible((n) => n + PAGE_SIZE)}
            className="mt-4 w-full text-sm text-[#2463a8] border border-slate-200 rounded-lg bg-white py-3 hover:bg-slate-100"
          >
            もっと見る(あと {matched.length - shown.length} 個)
          </button>
        )}
    </FeatureShell>
  );
}

/** 一覧の1個。語句・訳・例文・出題の状況を出し、色を付け替えられる */
function IdiomRow({
  idiom,
  progress,
  today,
  onChangeColor,
  onChangeImportant,
}: {
  idiom: Idiom;
  progress: ProgressMap;
  today: string;
  onChangeColor: (color: IdiomColor) => void;
  onChangeImportant: (important: boolean) => void;
}) {
  const p = progress.get(idiom.id);
  const asked = p?.timesAsked ?? 0;
  return (
    <li className="rounded-lg bg-white border border-slate-200 p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1">
            <ImportantStar value={isImportant(progress, idiom.id)} onChange={onChangeImportant} />
            <p className="font-semibold flex items-center gap-2">
              {idiom.phrase}
              <PronounceButton word={idiom.phrase} />
              <span className="text-xs font-normal text-slate-500">{LEVEL_LABELS[idiom.difficulty]}</span>
            </p>
          </div>
          <p className="text-sm text-slate-700">{idiom.meaningJa}</p>
          <div className="text-sm text-slate-500 mt-1 flex items-start gap-2">
            <div className="flex-1">
              <IdiomExample example={idiom.example} />
              <p className="text-slate-400">{idiom.exampleJa}</p>
            </div>
            <PronounceButton word={plainExample(idiom.example)} label="例文を再生" />
          </div>
          <p className="text-xs text-slate-400 mt-1">
            {idiom.category}・{idiom.level}
          </p>
          <p className="text-xs text-slate-400 mt-2">
            {asked === 0
              ? "まだ出していません"
              : `出題 ${asked}回・正解 ${p?.timesCorrect ?? 0}回・次の復習 ${dueLabel(p?.nextDueDate ?? null, today)}`}
          </p>
        </div>
        <ColorButtons value={colorOf(progress, idiom.id)} onChange={onChangeColor} />
      </div>
    </li>
  );
}
