import { useEffect, useState } from "react";
import PronounceButton from "../wordbook/PronounceButton";
import { lookupTerm, type DictionaryEntry } from "./lookup";

/** 語の意味の一覧。term が変わるたびに引き直す */
export default function DictionaryEntries({ term, hideMissing = false }: { term: string; hideMissing?: boolean }) {
  const [result, setResult] = useState<{ term: string; entries: DictionaryEntry[] | null } | null>(null);

  useEffect(() => {
    let active = true;
    lookupTerm(term).then(
      (entries) => active && setResult({ term, entries }),
      () => active && setResult({ term, entries: null }),
    );
    return () => {
      active = false;
    };
  }, [term]);

  if (!term.trim()) return null;
  if (result?.term !== term) return <p className="text-sm text-slate-500">辞書を読み込み中…</p>;
  if (result.entries === null) {
    return <p className="text-sm text-[#c0392b]">辞書を読み込めませんでした。通信できる状態でもう一度お試しください</p>;
  }
  // 別の欄(イディオム)に意味を出しているときは、「辞書にありません」を出さない
  if (result.entries.length === 0) return hideMissing ? null : <p className="text-sm text-slate-500">「{term}」は辞書にありません</p>;

  return (
    <ul className="space-y-3">
      {result.entries.map((entry) => (
        <li key={entry.headword}>
          <p className="flex items-center gap-2">
            <span className="font-bold text-slate-900">{entry.headword}</span>
            <PronounceButton word={entry.headword} />
          </p>
          {entry.wordbook && (
            <div className="mt-1 text-sm text-slate-800">
              <span className="mr-2 rounded bg-slate-100 px-1.5 py-0.5 text-xs text-slate-600">単語帳の意味</span>
              {entry.wordbook.meaningJa}
              {entry.wordbook.senses?.map((sense) => (
                <p key={sense.pos} className="text-slate-600">
                  【{sense.pos}】{sense.meaningJa}
                </p>
              ))}
            </div>
          )}
          {entry.meanings && (
            <ul className="mt-1 list-disc pl-5 text-sm leading-6 text-slate-700">
              {entry.meanings.map((meaning, i) => (
                <li key={i}>{meaning}</li>
              ))}
            </ul>
          )}
        </li>
      ))}
    </ul>
  );
}
