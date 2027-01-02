import { useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { isTypingTarget } from "../../shared/quizKeys";
import { toHeadword } from "../wordbook/wordbookRules";
import DictionarySearch from "./DictionarySearch";
import { useExamLocked } from "./examLock";

/** 辞書ボタンを出さない画面(辞書ページ自身と管理画面) */
const HIDDEN_PATHS = ["/dictionary", "/admin"];

/**
 * どの画面からでも辞書を引けるようにする、右下のボタンとパネル。
 * パネルは画面を覆わないので、本文や選択肢を見ながら調べられる。閉じると入力は消す(利用者の要望)。模試の実施中は出さない。
 */
export default function DictionaryDock() {
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const locked = useExamLocked();
  const panelRef = useRef<HTMLDivElement>(null);

  const close = () => {
    setOpen(false);
    setQuery("");
  };

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") return close();
      if (e.key !== "/" || e.repeat || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
      // 開くキーをもう一度押すと閉じる(利用者の要望)。辞書の検索欄でも閉じ、画面のほかの入力欄では文字として入れる
      if (isTypingTarget(e.target) && !panelRef.current?.contains(e.target as Node)) return;
      e.preventDefault();
      close();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open]);

  const hidden = locked || HIDDEN_PATHS.includes(pathname);

  // 「/」で開く(語を選んでいれば検索欄に入れる)。画面の入力欄で入力中は文字として入る
  useEffect(() => {
    if (open || hidden) return;
    const onSlash = (e: KeyboardEvent) => {
      if (e.key !== "/" || e.repeat || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || isTypingTarget(e.target)) return;
      e.preventDefault();
      const selected = toHeadword(window.getSelection()?.toString() ?? "");
      if (selected) setQuery(selected);
      setOpen(true);
    };
    document.addEventListener("keydown", onSlash);
    return () => document.removeEventListener("keydown", onSlash);
  }, [open, hidden]);

  if (hidden) return null;

  return (
    <>
      {/* ボタンが画面の下端の内容に重なったままにならないための余白 */}
      <div className="h-16 bg-[#f0f2f5]" aria-hidden />
      {open ? (
        <div
          ref={panelRef}
          role="dialog"
          aria-label="辞書"
          className="fixed inset-x-0 bottom-0 z-45 flex max-h-[55vh] flex-col rounded-t-xl border border-slate-300 bg-white shadow-lg sm:inset-x-auto sm:right-3 sm:bottom-3 sm:max-h-[70vh] sm:w-96 sm:rounded-xl"
        >
          <div className="flex items-center justify-between border-b border-slate-200 px-4 py-2">
            <h2 className="text-sm font-bold text-slate-900">辞書</h2>
            <button type="button" onClick={close} className="text-sm text-slate-500 hover:text-slate-900">
              閉じる
            </button>
          </div>
          {/* 下の余白は付けない(下端に貼り付ける追加のボタンが持つ) */}
          <div className="overflow-y-auto px-4 pt-3">
            <DictionarySearch query={query} onQueryChange={setQuery} autoFocus />
          </div>
        </div>
      ) : (
        <button
          type="button"
          // 押すと選択が外れる端末があるので、押し始めの時点の選択を検索欄に入れる
          onPointerDown={() => {
            const selected = toHeadword(window.getSelection()?.toString() ?? "");
            if (selected) setQuery(selected);
          }}
          onClick={() => setOpen(true)}
          className="fixed right-3 bottom-[calc(var(--action-bar-height,0px)+0.75rem)] lg:bottom-3 z-30 rounded-full border border-slate-300 bg-[#16233d] px-4 py-3 text-sm font-semibold text-white shadow-lg hover:bg-[#23365c]"
        >
          📖 辞書
        </button>
      )}
    </>
  );
}
