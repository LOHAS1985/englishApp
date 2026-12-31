import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { Link } from "react-router-dom";
import { CHAPTERS } from "../../content/grammarBook/chapters";
import type { Chapter } from "../../content/grammarBook/types";
import FeatureShell from "../../shared/components/FeatureShell";
import { BOOK_PARTS, type BookPart, chaptersOf, nextChapter, summarize, type BookSummary, type NextChapter } from "./bookOverview";
import { loadProgress, type Progress } from "./bookProgress";
import { useSavedItems } from "./savedItems";
import { hasChapter, loadChapter } from "./loadChapter";
import { SEARCH_LIMIT, highlightParts, queryTerms, searchBook, type BookHit } from "./search";

/** 文法の教科書の目次。章ごとに、読了と確認問題の最高得点を出す。上の欄から本文を検索できる */
export default function GrammarBook() {
  const progress = loadProgress();
  const summary = summarize(progress, hasChapter);
  const next = nextChapter(progress, hasChapter);
  const [query, setQuery] = useState("");
  // 書けている章の本文。検索を始めたときに一度だけ読む(目次だけを開くときは読まない)
  const [books, setBooks] = useState<Chapter[] | null>(null);
  const searching = query.trim().length > 0;
  const { items: savedItems } = useSavedItems();

  useEffect(() => {
    if (!searching || books !== null) return;
    let alive = true;
    const ids = CHAPTERS.map((c) => c.id).filter(hasChapter);
    void Promise.all(ids.map((id) => loadChapter(id))).then((list) => {
      if (alive) setBooks(list.filter((c): c is Chapter => c !== null));
    });
    return () => {
      alive = false;
    };
  }, [searching, books]);

  const hits = useMemo(() => (books && searching ? searchBook(books, query) : []), [books, query, searching]);

  return (
    <FeatureShell title="文法の教科書" summary={`読了 ${summary.read} / ${summary.total}章`}>

        <div className="mt-5">
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="語句で検索(例: 比較、仮定法、have to)"
            aria-label="教科書を検索"
            className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:outline-2 focus:outline-[#2463a8]"
          />
        </div>

        {searching ? (
          <SearchResults books={books} hits={hits} query={query} />
        ) : (
          <>
            <Hero next={next} />
            <Summary summary={summary} />
            <Link
              to="/grammar-book/saved"
              className="mt-3 flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 transition-colors hover:bg-slate-50"
            >
              <span className="font-semibold text-slate-900">★ 保存した項目</span>
              <span className="font-mono text-sm text-slate-600">{savedItems.length}件 →</span>
            </Link>
            {BOOK_PARTS.map((part) => (
              <PartList key={part.name} part={part} progress={progress} />
            ))}
          </>
        )}
    </FeatureShell>
  );
}

/** 次に読む章(しおりがあれば続きから)。全部読み終えていれば、そう出す */
function Hero({ next }: { next: NextChapter | null }) {
  if (!next) {
    return (
      <p className="mt-5 rounded-2xl bg-[#f2f7ea] px-5 py-4 text-sm font-semibold text-slate-800">
        すべての章を読み終えました。確認問題を解き直して、定着を確かめましょう。
      </p>
    );
  }
  const { chapter, resume } = next;
  return (
    <Link
      to={`/grammar-book/${chapter.id}`}
      aria-label={`${resume ? "続きから読む" : "次に読む"}: 第${chapter.no}章 ${chapter.title}`}
      className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-3 rounded-2xl bg-gradient-to-br from-[#16233d] to-[#2a3f66] px-5 py-5 text-white shadow-sm transition-opacity hover:opacity-95 sm:px-6"
    >
      <span className="font-mono text-5xl font-extrabold leading-none text-[#ffd27a]">{String(chapter.no).padStart(2, "0")}</span>
      <span className="min-w-[14rem] flex-1">
        <span className="block text-xs text-white/70">{resume ? "続きから読む" : "次に読む章"}</span>
        <span className="block text-xl font-bold">{chapter.title}</span>
        <span className="block text-sm text-white/80">{chapter.description}</span>
      </span>
      <span className="rounded-full bg-[#8fae4e] px-5 py-2 text-sm font-bold text-[#10210a]">{resume ? "続きを読む →" : "読み始める →"}</span>
    </Link>
  );
}

/** 読了・確認問題・未読の3つの集計 */
function Summary({ summary }: { summary: BookSummary }) {
  const cards: [string, string, string?][] = [
    ["読了", `${summary.read}章`],
    ["確認問題の正答率", summary.quizPercent === null ? "—" : `${summary.quizPercent}%`],
    ["未読", `${summary.unread}章`, summary.preparing > 0 ? `準備中 ${summary.preparing}章` : undefined],
  ];
  return (
    <dl className="mt-3 grid grid-cols-3 gap-2 sm:gap-3">
      {cards.map(([label, value, note]) => (
        <div key={label} className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 sm:px-4">
          <dt className="text-xs text-slate-600">{label}</dt>
          <dd className="font-mono text-xl font-bold text-slate-900 sm:text-2xl">{value}</dd>
          {note && <dd className="text-xs text-slate-600">{note}</dd>}
        </div>
      ))}
    </dl>
  );
}

/** 部の色(ライトの色を style に、ダークの色は変数で渡す。ダークでは index.css の .part-color が変数の色にする) */
const partStyle = (part: BookPart): CSSProperties => ({ color: part.color, ["--part-dark" as string]: part.colorDark });

/** 「部」ごとの章の表。章の行から本文へ。読了・確認問題・しおりは行の右に出す */
function PartList({ part, progress }: { part: (typeof BOOK_PARTS)[number]; progress: Progress }) {
  const chapters = chaptersOf(part);
  const done = chapters.filter((c) => progress[c.id]?.read).length;
  return (
    <section aria-label={part.name} className="mt-6">
      <h2 className="mb-2 flex flex-wrap items-baseline gap-x-3">
        <span className="part-color font-bold text-lg" style={partStyle(part)}>
          {part.name}
        </span>
        <span className="text-xs text-slate-600">{part.hint}</span>
        <span className="ml-auto font-mono text-xs text-slate-600">
          {done}/{chapters.length}
        </span>
      </h2>
      <ol className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        {chapters.map((c, i) => {
          const p = progress[c.id];
          const ready = hasChapter(c.id);
          const hasBadge = !!p && (p.quizBest !== undefined || !!p.read || (!!p.bookmark && !p.read));
          const row = `flex flex-wrap items-center gap-x-3 gap-y-0.5 px-3 py-2.5 sm:px-4 ${i > 0 ? "border-t border-slate-200" : ""} ${p?.read ? "bg-[#f2f7ea]" : ""}`;
          const body = (
            <>
              <span className="part-color w-7 shrink-0 font-mono text-sm font-bold" style={partStyle(part)}>
                {String(c.no).padStart(2, "0")}
              </span>
              <span className="w-full min-w-0 flex-1 sm:w-auto">
                <span className="block text-base font-semibold text-slate-900 sm:inline sm:mr-3">{c.title}</span>
                <span className="block text-xs text-slate-600 sm:inline">{ready ? c.description : "準備中"}</span>
              </span>
              {hasBadge && (
              <span className="flex w-full shrink-0 items-center gap-3 pl-10 text-xs text-slate-600 sm:w-auto sm:pl-0">
                {p?.quizBest !== undefined && p.quizTotal !== undefined && (
                  <span>
                    確認問題 {p.quizBest}/{p.quizTotal}
                  </span>
                )}
                {p?.bookmark && !p.read && (
                  <span>
                    しおり {p.bookmark.page + 1}/{p.bookmark.total}
                  </span>
                )}
                {p?.read && <span className="font-semibold text-[#6a8a3e]">✓ 読了</span>}
              </span>
              )}
            </>
          );
          return (
            <li key={c.id}>
              {ready ? (
                <Link to={`/grammar-book/${c.id}`} className={`${row} transition-colors hover:bg-slate-50`}>
                  {body}
                </Link>
              ) : (
                <div className={`${row} opacity-60`}>{body}</div>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}

/** 検索結果の一覧。どの章・節・項目かを出し、当たった語を強調する */
function SearchResults({ books, hits, query }: { books: Chapter[] | null; hits: BookHit[]; query: string }) {
  if (books === null) {
    return <p className="mt-5 text-sm text-slate-400">検索の準備中…</p>;
  }
  if (hits.length === 0) {
    return <p className="mt-5 text-sm text-slate-600">「{query.trim()}」に当たる箇所はありません。</p>;
  }
  const terms = queryTerms(query);
  return (
    <>
      <p className="mt-5 text-xs text-slate-500">
        {hits.length >= SEARCH_LIMIT ? `${SEARCH_LIMIT}件まで表示しています(語を足すと絞れます)` : `${hits.length}件`}
      </p>
      <ol className="mt-2 space-y-2">
        {hits.map((hit, i) => (
          <li key={i}>
            <Link
              to={hitPath(hit)}
              className="block rounded-lg border border-slate-200 bg-white px-4 py-3 transition-colors hover:bg-slate-50"
            >
              <span className="block text-xs text-slate-500">
                第{hit.chapterNo}章 {hit.chapterTitle}
                {hit.sectionTitle && <> › {hit.sectionTitle}</>}
                <span className="ml-2 text-slate-400">{hit.where}</span>
              </span>
              <span className="mt-1 block text-sm text-slate-700">
                {highlightParts(hit.snippet, terms).map((part, j) =>
                  part.hit ? (
                    <mark key={j} className="bg-transparent font-semibold underline decoration-[#e6b800] decoration-2">
                      {part.text}
                    </mark>
                  ) : (
                    <span key={j}>{part.text}</span>
                  ),
                )}
              </span>
            </Link>
          </li>
        ))}
      </ol>
    </>
  );
}

/** 検索結果から開く先。項目があればその項目のページ(?section=&item=) */
function hitPath(hit: BookHit): string {
  if (hit.sectionId === null) return `/grammar-book/${hit.chapterId}`;
  const params = new URLSearchParams({ section: hit.sectionId });
  if (hit.itemIndex !== null) params.set("item", String(hit.itemIndex));
  return `/grammar-book/${hit.chapterId}?${params.toString()}`;
}
