import { useEffect, useState } from "react";
import { addWordbookWord } from "../../api/client";
import { messageOf } from "../../shared/errorMessage";
import { toHeadword } from "../wordbook/wordbookRules";
import DictionaryEntries from "./DictionaryEntries";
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
      {suggestions.query === query && suggestions.words.length > 0 && (
        <div className="flex flex-wrap gap-1.5" aria-label="候補">
          {suggestions.words.map((word) => (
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
      <DictionaryEntries term={query} />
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
          {notice?.query === query && (
            <span className={`text-sm ${notice.ok ? "text-[#6a8a3e]" : "text-[#c0392b]"}`}>{notice.text}</span>
          )}
        </div>
      )}
    </div>
  );
}
