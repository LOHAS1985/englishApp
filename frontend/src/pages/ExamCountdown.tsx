import { daysBetween, jstToday, loadExamDates } from "../shared/examDates";

const LABEL = (days: number) => (days > 0 ? `あと${days}日` : days === 0 ? "今日" : "終了");

/** ホームの上部。TOEIC・英検の一次・二次までの日数だけを、横並びで出す */
export default function ExamCountdown({ today = jstToday() }: { today?: string }) {
  const dates = loadExamDates();
  const items = [
    { name: "TOEIC", date: dates.toeic },
    { name: "英検 一次", date: dates.eikenFirst },
    { name: "英検 二次", date: dates.eikenSecond },
  ];
  return (
    <ul aria-label="試験までの日数" className="mb-6 grid grid-cols-3 gap-2">
      {items.map((e) => (
        <li key={e.name} className="rounded-lg border border-slate-200 bg-white px-2 py-2 text-center">
          <p className="text-xs text-slate-500">{e.name}</p>
          <p className="font-mono text-lg font-semibold text-slate-900 sm:text-xl">{LABEL(daysBetween(today, e.date))}</p>
        </li>
      ))}
    </ul>
  );
}
