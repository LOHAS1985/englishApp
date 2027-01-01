import { useEffect, useState } from "react";
import { addWordbookWord, loadIdioms, type Idiom } from "../../api/client";
import IdiomAddForm from "../idioms/IdiomAddForm";
import PronounceButton from "../wordbook/PronounceButton";
import { messageOf } from "../../shared/errorMessage";
import { toHeadword } from "../wordbook/wordbookRules";
import DictionaryEntries from "./DictionaryEntries";
import { findIdioms, forgetOwnIdioms, loadOwnIdioms, suggestIdioms } from "./idiomLookup";
import { lookupTerm, suggestTerms } from "./lookup";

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
  const [own, setOwn] = useState<Idiom[]>([]);
  const [addForm, setAddForm] = useState<{ query: string; phrase: string; meaning: string } | null>(null);
  const idioms = findIdioms([...bundled, ...own], query);
  const searching = query.trim() !== "";

  // 語を入れたときに読む(同梱の一覧は大きいので、開いただけでは読まない)
  useEffect(() => {
    if (!searching) return;
    let active = true;
    loadIdioms().then(
      (list) => active && setBundled(list),
      () => {},
    );
    loadOwnIdioms().then((list) => active && setOwn(list));
    return () => {
      active = false;
    };
  }, [searching]);

  // 追加の欄を開く。意味は、辞書に載っていれば最初の1つを入れておく
  const openAddForm = async () => {
    if (!headword) return;
    const entries = await lookupTerm(headword).catch(() => []);
    setAddForm({ query, phrase: headword, meaning: entries[0]?.meanings?.[0]?.slice(0, 200) ?? "" });
  };

  const addedIdiom = (idiom: Idiom) => {
    forgetOwnIdioms();
    setOwn((list) => [...list, idiom]);
    setAddForm(null);
    setNotice({ query, ok: true, text: `「${idiom.phrase}」をイディオムに追加しました` });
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

  const save = async () => {
    if (!headword) return;
    setSaving(true);
    try {
      const result = await addWordbookWord(headword);
      const text = result.added ? "を単語帳に追加しました" : "はすでに単語帳にあります";
      setNotice({ query, ok: true, text: `「${result.word.word}」${text}` });
    } catch (e) {
      setNotice({ query, ok: false, text: messageOf(e, "登録に失敗しました") });
    } finally {
      setSaving(false);
    }
  };

  // 候補は、イディオムの語句を先に出して、辞書の見出し語を続ける
  const words = [
    ...new Set([
      ...suggestIdioms([...bundled, ...own], query),
      ...(suggestions.query === query ? suggestions.words : []),
    ]),
  ].slice(0, 8);

  return (
    <div className="space-y-3">
      <input
        type="search"
        aria-label="辞書で調べる語"
        placeholder="英単語・熟語を入力"
        value={query}
        onChange={(e) => onQueryChange(e.target.value)}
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
          <p className="flex items-center gap-2">
            <span className="font-bold text-slate-900">{idiom.phrase}</span>
            <PronounceButton word={idiom.phrase} />
          </p>
          <p className="mt-1 text-sm text-slate-800">
            <span className="mr-2 rounded bg-slate-100 px-1.5 py-0.5 text-xs text-slate-600">イディオムの意味</span>
            {idiom.meaningJa}
          </p>
          {idiom.example && <p className="text-sm text-slate-600">{idiom.example.replace(/\*\*/g, "")}</p>}
        </div>
      ))}
      <DictionaryEntries term={query} hideMissing={idioms.length > 0} />
      {headword && (
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={save}
            disabled={saving}
            className="rounded bg-[#16233d] px-4 py-2 text-sm font-semibold text-white hover:bg-[#23365c] disabled:opacity-50 transition-colors"
          >
            {saving ? "追加中…" : "単語帳に追加"}
          </button>
          {headword.includes(" ") && idioms.length === 0 && (
            <button
              type="button"
              onClick={openAddForm}
              className="rounded border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-100 transition-colors"
            >
              イディオムに追加
            </button>
          )}
          {notice?.query === query && (
            <span className={`text-sm ${notice.ok ? "text-[#6a8a3e]" : "text-[#c0392b]"}`}>{notice.text}</span>
          )}
        </div>
      )}
      {addForm?.query === query && (
        <IdiomAddForm
          initialPhrase={addForm.phrase}
          initialMeaning={addForm.meaning}
          onAdded={addedIdiom}
          onCancel={() => setAddForm(null)}
        />
      )}
    </div>
  );
}
