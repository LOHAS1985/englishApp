import type { ReactNode } from "react";
import PronounceButton from "./PronounceButton";

/** 一覧の行を開いたときの例文の枠(単語帳・イディオムで共通)。children は英文と訳 */
export function ExampleBox({ text, children }: { text: string; children: ReactNode }) {
  return (
    <div className="mt-3 flex items-start gap-2 rounded-lg bg-slate-100 p-3">
      <div className="min-w-0 flex-1">{children}</div>
      <PronounceButton word={text} label="例文を再生" />
    </div>
  );
}

/** 一覧の行の成績。正解の割合を帯で出す(次の復習日は、利用者の要望でいったん出さない) */
export function AccuracyBar({ asked, correct }: { asked: number; correct: number }) {
  if (asked === 0) return <p className="mt-3 text-xs text-slate-500">まだ出していません</p>;
  const rate = Math.round((correct / asked) * 100);
  return (
    <div className="mt-3 flex items-center gap-3 text-sm text-slate-700">
      <span>正解率 {rate}%</span>
      <div aria-hidden className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-200">
        <div className="h-full bg-[#6a8a3e]" style={{ width: `${rate}%` }} />
      </div>
      <span className="text-xs text-slate-500">
        {correct} / {asked}回
      </span>
    </div>
  );
}
