import { useEffect, useState, type KeyboardEvent } from "react";
import {
  addIdiomCandidate,
  addWordbookWord,
  loadIdioms,
  setIdiomImportant,
  setWordbookImportant,
  type Idiom,
} from "../../api/client";
import { flushOutbox } from "../../api/outbox";
import PronounceButton from "../wordbook/PronounceButton";
import { messageOf } from "../../shared/errorMessage";
import { toHeadword } from "../wordbook/wordbookRules";
import SenseList from "../wordbook/SenseList";
import DictionaryEntries from "./DictionaryEntries";
import { findIdioms, suggestIdioms } from "./idiomLookup";
import { suggestTerms } from "./lookup";

/** 語を入力して辞書を引く欄。辞書ページと、問題の画面に重ねるパネルで使う */
export default function DictionarySearch({
  query,
  onQueryChange,
  autoFocus = false,
}: {
  query: string;
  onQueryChange: (query: string) => void;
  autoFocus?: boolean;
}) {
  const [suggestions, setSuggestions] = useState<{ query: string; words: string[] }>({ query: "", words: [] });
  const [notice, setNotice] = useState<{ query: string; ok: boolean; text: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const headword = toHeadword(query);
  const [bundled, setBundled] = useState<Idiom[]>([]);
  const idioms = findIdioms(bundled, query);
  const searching = query.trim() !== "";

  // 語を入れたときに読む(一覧は大きいので、開いただけでは読まない)
  useEffect(() => {
    if (!searching) return;
    let active = true;
    loadIdioms().then(
      (list) => active && setBundled(list),
      () => {},
    );
    return () => {
      active = false;
    };
  }, [searching]);

  const addCandidate = async () => {
    if (!headword) return;
    setSaving(true);
    try {
      const added = await addIdiomCandidate(headword);
      setNotice({ query, ok: true, text: `「${added.phrase}」をイディオムの追加候補に入れました` });
    } catch (e) {
      setNotice({ query, ok: false, text: messageOf(e, "候補の追加に失敗しました") });
    } finally {
      setSaving(false);
    }
  };

  useEffect(() => {
    let active = true;
    suggestTerms(query).then(
      (words) => active && setSuggestions({ query, words }),
      () => {},
    );
    return () => {
      active = false;
    };
  }, [query]);

  /** 追加する。イディオムの一覧にある語句はイディオム(一覧に入っている)で、単語帳には入れない */
  const save = async () => {
    if (!headword) return;
    setSaving(true);
    try {
      // 一覧の読み込みを待たずに押されても、イディオムを単語帳に入れないように、ここで読む
      const matches = findIdioms(await loadIdioms().catch(() => []), query);
      if (matches.length > 0) {
        setNotice({ query, ok: true, text: `「${matches[0]!.phrase}」はすでにイディオムにあります` });
        return;
      }
      const result = await addWordbookWord(headword);
      const text = result.added ? "を単語帳に追加しました" : "はすでに単語帳にあります";
      setNotice({ query, ok: true, text: `「${result.word.word}」${text}` });
    } catch (e) {
      setNotice({ query, ok: false, text: messageOf(e, "登録に失敗しました") });
    } finally {
      setSaving(false);
    }
  };

  /** 重要語句にする。イディオムの一覧にある語句はイディオムを指定し、それ以外は単語帳に入れて指定する */
  const markImportant = async () => {
    if (!headword) return;
    setSaving(true);
    try {
      // 一覧の読み込みを待たずに押されても、イディオムを単語帳に入れないように、ここで読む
      const matches = findIdioms(await loadIdioms().catch(() => []), query);
      if (matches.length > 0) {
        await flushOutbox().catch(() => undefined);
        for (const idiom of matches) await setIdiomImportant(idiom.id, true);
        setNotice({ query, ok: true, text: `イディオム「${matches[0]!.phrase}」を重要語句にしました` });
        return;
      }
      const result = await addWordbookWord(headword);
      await setWordbookImportant(result.word.id, true);
      const text = result.added ? "を単語帳に追加して、重要語句にしました" : "を重要語句にしました";
      setNotice({ query, ok: true, text: `「${result.word.word}」${text}` });
    } catch (e) {
      setNotice({ query, ok: false, text: messageOf(e, "重要語句の指定に失敗しました") });
    } finally {
      setSaving(false);
    }
  };

  // Enter で追加(単語帳かイディオム)、Ctrl(⌘)+Enter で重要語句にする。日本語の変換を確定する Enter では動かさない
  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== "Enter" || e.nativeEvent.isComposing) return;
    e.preventDefault();
    if (e.repeat || saving) return;
    void (e.ctrlKey || e.metaKey ? markImportant() : save());
  };

  // 候補は、イディオムの語句を先に出して、辞書の見出し語を続ける
  const words = [
    ...new Set([...suggestIdioms(bundled, query), ...(suggestions.query === query ? suggestions.words : [])]),
  ].slice(0, 8);

  return (
    <div className="space-y-3">
      <input
        type="search"
        aria-label="辞書で調べる語"
        placeholder="英単語・熟語を入力"
        value={query}
        onChange={(e) => onQueryChange(e.target.value)}
        onKeyDown={onKeyDown}
        autoFocus={autoFocus}
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        className="w-full rounded border border-slate-300 bg-white px-3 py-2 text-base text-slate-900"
      />
      {words.length > 0 && (
        <div className="flex flex-wrap gap-1.5" aria-label="候補">
          {words.map((word) => (
            <button
              key={word}
              type="button"
              onClick={() => onQueryChange(word)}
              className="rounded-full border border-slate-200 bg-slate-100 px-3 py-1 text-xs text-slate-700 hover:border-slate-400"
            >
              {word}
            </button>
          ))}
        </div>
      )}
      {idioms.map((idiom) => (
        <div key={idiom.id}>
          <p className="flex flex-wrap items-center gap-2">
            <span className="text-xl font-bold text-slate-900">{idiom.phrase}</span>
            <PronounceButton word={idiom.phrase} />
          </p>
          <SenseList senses={[{ pos: "イディオム", meaningJa: idiom.meaningJa }]} large className="mt-2" />
          <p className="mt-2 text-sm text-slate-600">{idiom.example.replace(/\*\*/g, "")}</p>
        </div>
      ))}
      <DictionaryEntries term={query} hideMissing={idioms.length > 0} />
      {/* 追加のボタンは最下部に置き、意味が長くても隠れないように下端に貼り付ける(利用者の要望) */}
      {headword && (
        <div className="sticky bottom-0 z-10 grid grid-cols-2 gap-2 border-t border-slate-200 bg-white py-3">
          <button
            type="button"
            onClick={save}
            disabled={saving}
            className="rounded bg-[#16233d] px-3 py-2 text-sm font-semibold text-white hover:bg-[#23365c] disabled:opacity-50 transition-colors"
          >
            {saving ? "追加中…" : idioms.length > 0 ? "イディオムに追加" : "単語帳に追加"}
          </button>
          <button
            type="button"
            onClick={markImportant}
            disabled={saving}
            className="rounded border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-100 disabled:opacity-50 transition-colors"
          >
            ★ 重要語句にする
          </button>
          {headword.includes(" ") && idioms.length === 0 && (
            <button
              type="button"
              onClick={addCandidate}
              disabled={saving}
              className="col-span-2 rounded border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-100 disabled:opacity-50 transition-colors"
            >
              イディオムの候補に入れる
            </button>
          )}
          {notice?.query === query && (
            <span className={`col-span-2 text-sm ${notice.ok ? "text-[#6a8a3e]" : "text-[#c0392b]"}`}>{notice.text}</span>
          )}
        </div>
      )}
    </div>
  );
}
