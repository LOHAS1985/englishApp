import { useEffect, useState } from "react";
import { Link } from "react-router-dom";

/** 文の区切り1つ。S・V などの役割と、中をさらに分けたもの */
export interface Chunk {
  role: string;
  en: string;
  ja: string;
  note?: string;
  children?: Chunk[];
}

export interface AnalyzedSentence {
  en: string;
  pattern: string;
  chunks: Chunk[];
  structure: string;
  ja: string;
  points: { label: string; text: string; chapter?: string }[];
}

export interface PassageAnalysis {
  id: string;
  paragraphs: AnalyzedSentence[][];
}

// 解説は1題1ファイル(scripts/analysis/build.py が作る)。開いた題の分だけ読み込む
const loaders = import.meta.glob<PassageAnalysis>("../../content/readingAnalysis/*.json", { import: "default" });

function ChunkList({ chunks }: { chunks: Chunk[] }) {
  return (
    <ul className="space-y-1.5">
      {chunks.map((chunk, i) => (
        <li key={i}>
          <div className="flex items-start gap-2">
            <span className="mt-0.5 w-9 shrink-0 rounded bg-slate-100 text-center text-xs font-bold text-slate-700">
              {chunk.role}
            </span>
            <div className="min-w-0">
              <p className="font-serif text-slate-900">{chunk.en}</p>
              <p className="text-slate-600">{chunk.ja}</p>
              {chunk.note && <p className="text-xs leading-5 text-slate-500">{chunk.note}</p>}
            </div>
          </div>
          {chunk.children && (
            <div className="mt-1.5 ml-4 border-l-2 border-slate-200 pl-2">
              <ChunkList chunks={chunk.children} />
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}

function Sentence({ sentence }: { sentence: AnalyzedSentence }) {
  // 開くまで中身を作らない(長文は20文を超える)
  const [open, setOpen] = useState(false);
  return (
    <details onToggle={(e) => setOpen(e.currentTarget.open)} className="border-t border-slate-200 py-2">
      <summary className="cursor-pointer font-serif text-[0.9375rem] leading-7 text-slate-800">{sentence.en}</summary>
      {open && (
        <div className="mt-2 space-y-3 text-sm leading-6">
          <ChunkList chunks={sentence.chunks} />
          <p className="text-slate-800">
            <span className="mr-2 font-bold">{sentence.pattern}</span>
            {sentence.structure}
          </p>
          <p className="text-slate-800">
            <span className="mr-2 text-xs font-semibold text-slate-500">訳</span>
            {sentence.ja}
          </p>
          <ul className="space-y-1">
            {sentence.points.map((point) => (
              <li key={point.label} className="text-slate-700">
                <span className="font-semibold">{point.label}</span>:{point.text}
                {point.chapter && (
                  <Link to={`/grammar-book/${point.chapter}`} className="ml-2 text-xs text-slate-500 underline">
                    教科書で確認
                  </Link>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </details>
  );
}

/** 本文の一文ごとの文法解説。解説がまだ無い題では何も出さない */
export default function SentenceAnalysis({ passageId }: { passageId: string }) {
  const [analysis, setAnalysis] = useState<PassageAnalysis | null>(null);

  useEffect(() => {
    let active = true;
    const load = loaders[`../../content/readingAnalysis/${passageId}.json`];
    load?.().then(
      (data) => active && setAnalysis(data),
      () => {},
    );
    return () => {
      active = false;
    };
  }, [passageId]);

  if (analysis?.id !== passageId) return null;
  return (
    <section aria-label="一文ずつの文法解説" className="mt-3 rounded-md border border-slate-200 p-4">
      <h3 className="mb-1 text-xs font-semibold text-slate-500">一文ずつの文法解説(文を押すと開きます)</h3>
      <p className="mb-2 text-xs text-slate-500">
        S=主語 V=動詞 O=目的語 C=補語 M=修飾語 接=接続詞。字下げは、上の区切りの中の組み立てです。
      </p>
      {analysis.paragraphs.flat().map((sentence, i) => (
        <Sentence key={`${passageId}-${i}`} sentence={sentence} />
      ))}
    </section>
  );
}
