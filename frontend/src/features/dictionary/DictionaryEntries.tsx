import { useEffect, useState } from "react";
import HighlightedExample from "../wordbook/HighlightedExample";
import PronounceButton from "../wordbook/PronounceButton";
import SenseList from "../wordbook/SenseList";
import { groupByPos, pronunciationOf } from "./ejdict";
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
    <ul className="space-y-5">
      {result.entries.map((entry) => (
        <EntryView key={entry.headword} entry={entry} />
      ))}
    </ul>
  );
}

/**
 * 1語の表示。発音記号、品詞ごとの意味(単語帳の語はその意味、それ以外は辞書の記号から分ける)、
 * 単語帳の例文を出し、辞書の意味の全部は畳んでおく
 */
function EntryView({ entry }: { entry: DictionaryEntry }) {
  const ipa = entry.meanings ? pronunciationOf(entry.meanings.join(" / ")) : null;
  const own = entry.wordbook;
  const senses = own?.senses?.length
    ? own.senses
    : own
      ? [{ pos: null, meaningJa: own.meaningJa }]
      : groupByPos(entry.meanings ?? []);
  return (
    <li>
      <p className="flex flex-wrap items-center gap-2">
        <span className="text-xl font-bold text-slate-900">{entry.headword}</span>
        {ipa && <span className="text-sm text-slate-500">[{ipa}]</span>}
        <PronounceButton word={entry.headword} />
      </p>
      <SenseList senses={senses} large className="mt-2" />
      {own?.example && (
        <div className="mt-3 border-t border-slate-200 pt-2">
          <HighlightedExample text={own.example.en} word={own.example.answer} className="text-sm text-slate-700" />
          <p className="text-sm text-slate-500">{own.example.ja}</p>
        </div>
      )}
      {entry.meanings && (
        <details className="mt-2">
          <summary className="cursor-pointer text-sm text-[#2463a8]">辞書の意味をすべて見る</summary>
          <ul className="mt-1 list-disc pl-5 text-sm leading-6 text-slate-700">
            {entry.meanings.map((meaning, i) => (
              <li key={i}>{meaning}</li>
            ))}
          </ul>
        </details>
      )}
    </li>
  );
}
