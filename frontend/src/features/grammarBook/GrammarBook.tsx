import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { CHAPTERS } from "../../content/grammarBook/chapters";
import type { Chapter } from "../../content/grammarBook/types";
import Header from "../../shared/components/Header";
import { loadProgress } from "./bookProgress";
import { hasChapter, loadChapter } from "./loadChapter";
import { SEARCH_LIMIT, highlightParts, queryTerms, searchBook, type BookHit } from "./search";

/** 文法の教科書の目次。章ごとに、読了と確認問題の最高得点を出す。上の欄から本文を検索できる */
export default function GrammarBook() {
  const progress = loadProgress();
  const readCount = CHAPTERS.filter((c) => progress[c.id]?.read).length;
  const [query, setQuery] = useState("");
  // 書けている章の本文。検索を始めたときに一度だけ読む(目次だけを開くときは読まない)
  const [books, setBooks] = useState<Chapter[] | null>(null);
  const searching = query.trim().length > 0;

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
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <Header />
      <main className="mx-auto w-full max-w-[48rem] px-4 py-8 sm:px-6">
        <Link to="/" className="text-sm text-[#2463a8] hover:underline">
          ← ホーム
        </Link>
        <h1 className="mt-4 font-serif text-2xl text-slate-900">文法の教科書</h1>
        <p className="mt-2 text-xs text-slate-500">
          読了 {readCount} / {CHAPTERS.length}章
        </p>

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
          <ol className="mt-5 space-y-2">
            {CHAPTERS.map((c) => {
              const p = progress[c.id];
              const ready = hasChapter(c.id);
              const body = (
                <>
                  <span className="w-7 shrink-0 font-mono text-sm text-slate-400">{c.no}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-base font-semibold text-slate-900">{c.title}</span>
                    <span className="block text-xs text-slate-500">{ready ? c.description : "準備中"}</span>
                  </span>
                  {p?.quizBest !== undefined && p.quizTotal !== undefined && (
                    <span className="shrink-0 text-xs text-slate-500">
                      確認問題 {p.quizBest}/{p.quizTotal}
                    </span>
                  )}
                  {p?.bookmark && (
                    <span className="shrink-0 text-xs text-slate-500">
                      しおり {p.bookmark.page + 1}/{p.bookmark.total}
                    </span>
                  )}
                  {p?.read && <span className="shrink-0 text-xs font-semibold text-[#6a8a3e]">✓ 読了</span>}
                </>
              );
              return (
                <li key={c.id}>
                  {ready ? (
                    <Link
                      to={`/grammar-book/${c.id}`}
                      className="flex items-center gap-3 rounded-lg border border-slate-200 bg-white px-4 py-3 transition-colors hover:bg-slate-50"
                    >
                      {body}
                    </Link>
                  ) : (
                    <div className="flex items-center gap-3 rounded-lg border border-slate-200 bg-white px-4 py-3 opacity-60">
                      {body}
                    </div>
                  )}
                </li>
              );
            })}
          </ol>
        )}
      </main>
    </div>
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
