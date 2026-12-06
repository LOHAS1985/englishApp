import type { Exam } from "../shared/exams";
import { examBreakdown, examQuestionCounts, type PartCount } from "../shared/questionCounts";

const n = (v: number) => v.toLocaleString("ja-JP");

function Skill({ name, total, parts }: { name: string; total: number; parts: PartCount[] }) {
  return (
    <div className="mt-2">
      <p className="flex justify-between text-sm font-semibold text-slate-900">
        <span>{name}</span>
        <span>{n(total)}問</span>
      </p>
      <ul className="mt-0.5 text-xs text-slate-700">
        {parts.map((p) => (
          <li key={p.label} className="flex justify-between">
            <span>{p.label}</span>
            <span>{n(p.count)}問</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** 試験ごとの問題数の内訳。リスニング・リーディングのパート別に出す */
export default function QuestionCountBlock({ exam, title }: { exam: Exam; title: string }) {
  const total = examQuestionCounts(exam);
  const parts = examBreakdown(exam);
  return (
    <div className="rounded-lg border border-slate-200 bg-white px-4 py-2.5 shadow-sm" role="group" aria-label={`${title}の問題数`}>
      <p className="flex items-baseline justify-between text-lg font-bold text-slate-900">
        <span>{title}</span>
        <span className="text-base">{n(total.listening + total.reading)}問</span>
      </p>
      <Skill name="リスニング" total={total.listening} parts={parts.listening} />
      <Skill name="リーディング" total={total.reading} parts={parts.reading} />
    </div>
  );
}
