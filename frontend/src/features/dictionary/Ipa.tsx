import { useEffect, useState } from "react";
import { wordPronunciation } from "./pronunciation";

/** 英単語の右に出す発音記号。無い語(2語以上の語句など)は何も出さない */
export default function Ipa({ word }: { word: string }) {
  const [found, setFound] = useState<{ word: string; ipa: string | null } | null>(null);

  useEffect(() => {
    let active = true;
    wordPronunciation(word).then(
      (ipa) => active && setFound({ word, ipa }),
      () => {},
    );
    return () => {
      active = false;
    };
  }, [word]);

  if (found?.word !== word || !found.ipa) return null;
  return <span className="text-sm font-normal text-slate-500">[{found.ipa}]</span>;
}
