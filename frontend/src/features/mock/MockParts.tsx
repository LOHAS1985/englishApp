import { useState, type ReactNode, type Ref } from "react";
import { Link } from "react-router-dom";
import Header from "../../shared/components/Header";
import { LETTERS } from "../../shared/shuffle";
import ChoiceToggle from "../../shared/components/ChoiceToggle";
import { ACTIVE_QUESTION_CLASS, QUESTION_SCROLL_CLASS } from "../../shared/useQuestionCursor";

/** 模試の各画面の枠(ヘッダー・カード・ホームへの戻り) */
export function MockPage({ children, wide = false }: { children: ReactNode; wide?: boolean }) {
  return (
    <div className="min-h-screen bg-[#f0f2f5]">
      <Header />
      <div className="flex justify-center px-4 py-8 sm:px-5 sm:py-12">
        <div
          className={`w-full max-w-[47.5rem] question-card bg-white border border-slate-200 rounded-md p-5 sm:p-8 ${
            wide ? "lg:max-w-[90rem]" : ""
          }`}
        >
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
  collapsible = false,
  active = false,
  blockRef,
}: {
  /** 数字キーが効いている設問 */
  active?: boolean;
  blockRef?: Ref<HTMLDivElement>;
  /** 長文読解の設問は、PC の幅で選択肢を開閉できる */
  collapsible?: boolean;
  no: number;
  question: string;
  choices: string[];
  value: string;
  onChange: (letter: string) => void;
}) {
  const [open, setOpen] = useState(true);
  return (
    <div
      ref={blockRef}
      className={`border border-slate-200 rounded-md p-4 ${QUESTION_SCROLL_CLASS} ${active ? ACTIVE_QUESTION_CLASS : ""}`}
    >
      <div className="flex items-start justify-between gap-3 mb-3">
        <p className="text-sm font-semibold text-slate-900">
          {question ? `No. ${no}. ${question}` : `No. ${no}`}
        </p>
        {collapsible && (
          <ChoiceToggle label={`No. ${no}`} open={open} selected={value} onToggle={() => setOpen((o) => !o)} />
        )}
      </div>
      <div className={`space-y-2 ${open ? "" : "lg:hidden"}`}>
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

/** ライティング1題の答案欄。語数を数えて、目安の範囲に入っているかを出す */
export function WritingBlock({
  title,
  instruction,
  passage,
  minWords,
  maxWords,
  value,
  onChange,
}: {
  title: string | null;
  /** 指示文(意見論述は「POINTS: ...」を含む) */
  instruction: string | null;
  /** 要約の記事。意見論述は無い */
  passage: string | null;
  minWords: number;
  maxWords: number;
  value: string;
  onChange: (text: string) => void;
}) {
  const words = value.trim() === "" ? 0 : value.trim().split(/\s+/).length;
  const inRange = words >= minWords && words <= maxWords;
  return (
    <div className="border border-slate-200 rounded-md p-4">
      {title && <p className="text-sm font-semibold text-slate-900 mb-2">{title}</p>}
      {instruction && <p className="text-sm text-slate-700 whitespace-pre-line mb-3">{instruction}</p>}
      {passage && (
        <div className="font-serif text-[0.9375rem] leading-7 text-slate-800 border border-slate-200 rounded-md p-4 bg-slate-50 whitespace-pre-wrap mb-3">
          {passage}
        </div>
      )}
      <textarea
        aria-label={`答案(${title ?? "ライティング"})`}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        rows={passage ? 7 : 10}
        className="w-full border border-slate-300 rounded px-3 py-2 text-sm font-serif leading-relaxed"
      />
      <p className={`text-xs mt-1 font-mono ${inRange ? "text-[#6a8a3e]" : "text-slate-500"}`}>
        {words} 語(目安 {minWords}〜{maxWords} 語)
      </p>
    </div>
  );
}
