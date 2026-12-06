import type { Exam } from "../shared/exams";
import { examBreakdown, examQuestionCounts, type PartCount } from "../shared/questionCounts";

const n = (v: number) => v.toLocaleString("ja-JP");

/** 技能の見出し行(合計)と、パートごとの行。セットが無いパート(文法・語彙)は「-」 */
function SkillRows({ name, total, parts }: { name: string; total: number; parts: PartCount[] }) {
  // 技能の合計のセット数は、全パートにセットがあるときだけ出す(文法・語彙が混ざると意味が変わるため)
  const totalSets = parts.every((p) => p.sets !== null) ? parts.reduce((s, p) => s + (p.sets ?? 0), 0) : null;
  return (
    <>
      <tr className="border-t border-slate-200 bg-slate-50 font-semibold text-slate-900">
        <th scope="row" className="py-1 pr-2 text-left font-semibold">
          {name}
        </th>
        <td className="py-1 text-right">{totalSets === null ? "-" : n(totalSets)}</td>
        <td className="py-1 text-right">{n(total)}</td>
      </tr>
      {parts.map((p) => (
        <tr key={p.label} className="border-t border-slate-100 text-slate-700">
          <th scope="row" className="py-0.5 pl-3 pr-2 text-left font-normal">
            {p.label}
          </th>
          <td className="py-0.5 text-right">{p.sets === null ? "-" : n(p.sets)}</td>
          <td className="py-0.5 text-right">{n(p.count)}</td>
        </tr>
      ))}
    </>
  );
}

/** 試験ごとの問題数の表。リスニング・リーディングのパート別に、セット数と問題数(設問の数)を出す */
export default function QuestionCountBlock({ exam, title }: { exam: Exam; title: string }) {
  const total = examQuestionCounts(exam);
  const parts = examBreakdown(exam);
  return (
    <div className="rounded-lg border border-slate-200 bg-white px-4 py-2.5 shadow-sm" role="group" aria-label={`${title}の問題数`}>
      <p className="flex items-baseline justify-between text-lg font-bold text-slate-900">
        <span>{title}</span>
        <span className="text-base">{n(total.listening + total.reading)}問</span>
      </p>
      <table className="mt-1 w-full text-xs">
        <thead>
          <tr className="text-slate-500">
            <th scope="col" className="py-0.5 text-left font-normal">
              区分
            </th>
            <th scope="col" className="w-16 py-0.5 text-right font-normal">
              セット
            </th>
            <th scope="col" className="w-20 py-0.5 text-right font-normal">
              問題数
            </th>
          </tr>
        </thead>
        <tbody>
          <SkillRows name="リスニング" total={total.listening} parts={parts.listening} />
          <SkillRows name="リーディング" total={total.reading} parts={parts.reading} />
        </tbody>
      </table>
    </div>
  );
}
