import { daysBetween, jstToday, loadExamDates } from "../shared/examDates";
import type { Exam } from "../shared/exams";

const LABEL = (days: number) => (days > 0 ? `あと${days}日` : days === 0 ? "今日" : "終了");

/** 試験対策の各試験のカードの中に出す、その試験までの日数(英検は一次・二次) */
export default function ExamCountdown({ exam, today = jstToday() }: { exam: Exam; today?: string }) {
  const dates = loadExamDates();
  const items =
    exam === "toeic"
      ? [{ name: "", date: dates.toeic }]
      : [
          { name: "一次 ", date: dates.eikenFirst },
          { name: "二次 ", date: dates.eikenSecond },
        ];
  return (
    <span className="mt-1 flex flex-wrap gap-x-3 text-sm text-slate-800">
      {items.map((e) => (
        <span key={e.name}>
          {e.name}
          <span className="font-mono font-semibold text-slate-900">{LABEL(daysBetween(today, e.date))}</span>
        </span>
      ))}
    </span>
  );
}
