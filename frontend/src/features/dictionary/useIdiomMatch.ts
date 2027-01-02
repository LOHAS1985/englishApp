import { useEffect, useState } from "react";
import { loadIdioms } from "../../api/client";
import { findIdioms } from "./idiomLookup";

/** 語句がイディオムの一覧にあれば、その見出し(took over なら take over)。無ければ null */
export async function idiomPhraseOf(term: string): Promise<string | null> {
  if (!term.trim().includes(" ")) return null;
  return findIdioms(await loadIdioms().catch(() => []), term)[0]?.phrase ?? null;
}

/** 追加のボタンの表示(単語帳かイディオムか)を決めるための idiomPhraseOf */
export function useIdiomMatch(term: string): string | null {
  const [found, setFound] = useState<{ term: string; phrase: string | null } | null>(null);
  useEffect(() => {
    let active = true;
    void idiomPhraseOf(term).then((phrase) => active && setFound({ term, phrase }));
    return () => {
      active = false;
    };
  }, [term]);
  return found?.term === term ? found.phrase : null;
}
