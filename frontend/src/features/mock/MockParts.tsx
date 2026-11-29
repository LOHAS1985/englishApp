import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import Header from "../../shared/components/Header";
import { LETTERS } from "../../shared/shuffle";

/** 模試の各画面の枠(ヘッダー・カード・ホームへの戻り) */
export function MockPage({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen bg-[#f0f2f5]">
      <Header />
      <div className="flex justify-center px-4 py-8 sm:px-5 sm:py-12">
        <div className="w-full max-w-[47.5rem] question-card bg-white border border-slate-200 rounded-md p-5 sm:p-8">
          {children}
          <p className="mt-10 text-xs text-slate-400">
            <Link to="/" className="underline">ホームに戻る</Link>
          </p>
        </div>
      </div>
    </div>
  );
}

/** 1問分。音声だけの形式(Part 2)は選択肢の文字が無いので記号だけを出す */
export function QuestionBlock({
  no,
  question,
  choices,
  value,
  onChange,
}: {
  no: number;
  question: string;
  choices: string[];
  value: string;
  onChange: (letter: string) => void;
}) {
  return (
    <div className="border border-slate-200 rounded-md p-4">
      <p className="text-sm font-semibold text-slate-900 mb-3">
        {question ? `No. ${no}. ${question}` : `No. ${no}`}
      </p>
      <div className="space-y-2">
        {choices.map((text, ci) => {
          const letter = LETTERS[ci];
          const selected = value === letter;
          return (
            <button
              key={letter}
              onClick={() => onChange(letter)}
              aria-pressed={selected}
              className={`w-full text-left border rounded px-3 py-2.5 text-sm transition-colors ${
                selected ? "border-[#8fae4e] bg-[#f2f7ea]" : "border-slate-200 hover:border-[#8fae4e]"
              }`}
            >
              <span className="font-mono font-semibold mr-2">({letter})</span>
              {text}
            </button>
          );
        })}
      </div>
    </div>
  );
}
