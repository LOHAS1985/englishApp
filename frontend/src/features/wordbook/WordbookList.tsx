import { useEffect, useMemo, useRef, useState } from "react";
import {
  addWordbookWord,
  deleteWordbookWord,
  fetchWordbookWords,
  setWordbookColor,
  setWordbookExample,
  setWordbookImportant,
  setWordbookMeaning,
  type WordbookColor,
  type WordbookWord,
} from "../../api/client";
import FeatureShell from "../../shared/components/FeatureShell";
import { messageOf } from "../../shared/errorMessage";
import WordbookWordRow from "./WordbookWordRow";
import type { ExampleDraft } from "./WordbookWordRow";
import {
  COLOR_LABELS,
  COLOR_ORDER,
  FILTER_LABELS,
  PAGE_SIZE,
  SORT_LABELS,
  matchesFilter,
  matchesLevel,
  LEVEL_FILTERS,
  LEVEL_LABELS,
  type LevelFilter,
  matchesQuery,
  sortWords,
  todayJst,
  toHeadword,
  type WordFilter,
  type WordSort,
} from "./wordbookRules";

const FILTERS: WordFilter[] = ["ALL", "IMPORTANT", "DUE", "UNSEEN", ...COLOR_ORDER];
const SORTS = Object.keys(SORT_LABELS) as WordSort[];

const filterLabel = (f: WordFilter) =>
  f === "ALL" || f === "IMPORTANT" || f === "DUE" || f === "UNSEEN" ? FILTER_LABELS[f] : COLOR_LABELS[f];

/**
 * 単語帳の一覧。重要語句・色・今日の復習・未学習・水準で絞り込み、検索(語・訳・例文)、並べ替え、色の付け替え、
 * 重要語句の指定、訳と例文の修正、手動追加、削除ができる。語が多いので50語ずつ出す。
 */
export default function WordbookList() {
  const [words, setWords] = useState<WordbookWord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState<WordFilter>("ALL");
  const [level, setLevel] = useState<LevelFilter>("ALL");
  const [sort, setSort] = useState<WordSort>("ADDED");
  const [query, setQuery] = useState("");
  const [visible, setVisible] = useState(PAGE_SIZE);
  const [newWord, setNewWord] = useState("");
  const [notice, setNotice] = useState("");

  const today = useMemo(() => todayJst(), []);

  const reload = () =>
    fetchWordbookWords()
      .then(setWords)
      .catch((e: Error) => setError(e.message))
      .finally(() => setLoading(false));

  useEffect(() => {
    void reload();
  }, []);

  const matched = useMemo(
    () =>
      sortWords(
        words.filter((w) => matchesFilter(w, filter, today) && matchesLevel(w, level) && matchesQuery(w, query)),
        sort,
      ),
    [words, filter, level, query, sort, today],
  );
  const shown = matched.slice(0, visible);

  const countOf = (f: WordFilter) => words.filter((w) => matchesFilter(w, f, today)).length;

  // 絞り込み・検索・並べ替えを変えたら、先頭の50語から見直す
  const resetPage = () => setVisible(PAGE_SIZE);

  const add = async () => {
    const word = toHeadword(newWord);
    if (!word) {
      setNotice("英単語か、5語までの語句を入力してください");
      return;
    }
    try {
      const result = await addWordbookWord(word);
      setNotice(
        result.added
          ? `「${result.word.word}」を追加しました(訳は毎日7時に調べます)`
          : `「${result.word.word}」はすでに単語帳にあります`,
      );
      setNewWord("");
      await reload();
    } catch (e) {
      setNotice(messageOf(e, "登録に失敗しました"));
    }
  };

  /** 色を保存している単語の ID。保存が終わるまで、同じ単語の色は続けて変えない */
  const colorPendingRef = useRef(new Set<number>());

  const changeColor = async (word: WordbookWord, color: WordbookColor) => {
    if (word.color === color || colorPendingRef.current.has(word.id)) return;
    const previous = word.color;
    colorPendingRef.current.add(word.id);
    // 保存の応答を待たず、先に画面の色を変える
    setWords((current) => current.map((w) => (w.id === word.id ? { ...w, color } : w)));
    try {
      const updated = await setWordbookColor(word.id, color);
      setWords((current) => current.map((w) => (w.id === updated.id ? updated : w)));
    } catch (e) {
      // 保存できなかったら、元の色に戻す
      setWords((current) => current.map((w) => (w.id === word.id ? { ...w, color: previous } : w)));
      setNotice(messageOf(e, "色の変更に失敗しました"));
    } finally {
      colorPendingRef.current.delete(word.id);
    }
  };

  /** 重要語句の指定を保存している単語の ID */
  const importantPendingRef = useRef(new Set<number>());

  const changeImportant = async (word: WordbookWord, important: boolean) => {
    if (importantPendingRef.current.has(word.id)) return;
    importantPendingRef.current.add(word.id);
    // 保存の応答を待たず、先に画面の表示を変える
    setWords((current) => current.map((w) => (w.id === word.id ? { ...w, important } : w)));
    try {
      const updated = await setWordbookImportant(word.id, important);
      setWords((current) => current.map((w) => (w.id === updated.id ? updated : w)));
    } catch (e) {
      setWords((current) => current.map((w) => (w.id === word.id ? { ...w, important: !important } : w)));
      setNotice(messageOf(e, "重要語句の変更に失敗しました"));
    } finally {
      importantPendingRef.current.delete(word.id);
    }
  };

  const saveMeaning = async (word: WordbookWord, meaning: string) => {
    try {
      const updated = await setWordbookMeaning(word.id, meaning);
      setWords((current) => current.map((w) => (w.id === updated.id ? updated : w)));
      return true;
    } catch (e) {
      setNotice(messageOf(e, "訳の変更に失敗しました"));
      return false;
    }
  };

  const saveExample = async (word: WordbookWord, draft: ExampleDraft) => {
    try {
      const updated = await setWordbookExample(word.id, draft.en, draft.answer, draft.ja);
      setWords((current) => current.map((w) => (w.id === updated.id ? updated : w)));
      setNotice(
        updated.exampleJa ? "" : "例文の訳が空なので、翌日の調査で取り直します(それまで穴埋めには出ません)",
      );
      return true;
    } catch (e) {
      setNotice(messageOf(e, "例文の変更に失敗しました"));
      return false;
    }
  };

  const remove = async (word: WordbookWord) => {
    if (!window.confirm(`「${word.word}」を単語帳から削除しますか?`)) return;
    try {
      await deleteWordbookWord(word.id);
      setWords((current) => current.filter((w) => w.id !== word.id));
    } catch (e) {
      setNotice(messageOf(e, "削除に失敗しました"));
    }
  };

  return (
    <FeatureShell title="単語一覧" back={{ to: "/wordbook", label: "単語帳" }}>

        <div className="rounded-lg bg-white border border-slate-200 p-4 mb-6">
          <p className="text-sm font-semibold text-slate-700 mb-2">単語を追加</p>
          <div className="flex gap-3">
            <input
              aria-label="追加する単語"
              value={newWord}
              onChange={(e) => setNewWord(e.target.value)}
              placeholder="英単語・語句(due to など)"
              className="flex-1 border border-slate-300 rounded px-3 py-2 text-sm"
            />
            <button
              onClick={add}
              className="text-sm font-semibold text-white bg-[#16233d] rounded px-4 py-2 hover:bg-[#23365c] transition-colors"
            >
              追加
            </button>
          </div>
          {notice && <p className="text-sm text-slate-600 mt-2">{notice}</p>}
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
        <div className="flex flex-col sm:flex-row gap-3 mb-6">
          <input
            aria-label="検索"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              resetPage();
            }}
            placeholder="英単語・訳・例文で検索"
            className="flex-1 border border-slate-300 rounded px-3 py-2 text-sm"
          />
          <select
            aria-label="レベル"
            value={String(level)}
            onChange={(e) => {
              setLevel(e.target.value === "ALL" ? "ALL" : (Number(e.target.value) as LevelFilter));
              resetPage();
            }}
            className="border border-slate-300 rounded px-3 py-2 text-sm bg-white"
          >
            {LEVEL_FILTERS.map((l) => (
              <option key={l} value={String(l)}>
                {l === "ALL" ? "すべてのレベル" : LEVEL_LABELS[l]}
              </option>
            ))}
          </select>
          <select
            aria-label="並べ替え"
            value={sort}
            onChange={(e) => {
              setSort(e.target.value as WordSort);
              resetPage();
            }}
            className="border border-slate-300 rounded px-3 py-2 text-sm bg-white"
          >
            {SORTS.map((s) => (
              <option key={s} value={s}>
                {SORT_LABELS[s]}
              </option>
            ))}
          </select>
        </div>

        {loading && <p className="text-sm text-slate-400">読み込み中…</p>}
        {error && <p className="text-sm text-[#c0392b]">{error}</p>}
        {!loading && !error && matched.length === 0 && <p className="text-sm text-slate-500">該当する単語がありません。</p>}

        <ul className="space-y-3">
          {shown.map((word) => (
            <WordbookWordRow
              key={word.id}
              word={word}
              today={today}
              onChangeColor={(color) => changeColor(word, color)}
              onChangeImportant={(important) => changeImportant(word, important)}
              onSaveMeaning={(meaning) => saveMeaning(word, meaning)}
              onSaveExample={(draft) => saveExample(word, draft)}
              onRemove={() => remove(word)}
            />
          ))}
        </ul>

        {matched.length > shown.length && (
          <button
            onClick={() => setVisible((n) => n + PAGE_SIZE)}
            className="mt-4 w-full text-sm text-[#2463a8] border border-slate-200 rounded-lg bg-white py-3 hover:bg-slate-100"
          >
            もっと見る(あと {matched.length - shown.length} 語)
          </button>
        )}
    </FeatureShell>
  );
}
