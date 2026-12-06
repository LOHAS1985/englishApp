import { daysUntil, type HomeSettings } from "../shared/homeSettings";

interface Props {
  settings: HomeSettings;
  /** テストで今日を固定するため */
  today?: string;
}

const label = (days: number) => (days > 0 ? `あと${days}日` : days === 0 ? "今日" : "実施済み");

/** ホームの上部に出す、試験までの日数。1行にまとめる */
export default function ExamCountdown({ settings, today }: Props) {
  const exams = [
    { name: "TOEIC", date: settings.toeicDate },
    { name: "英検準1級", date: settings.eikenDate },
  ];
  return (
    <ul aria-label="試験までの日数" className="mb-6 flex flex-wrap gap-2 text-sm">
      {exams.map((e) => {
        const days = daysUntil(e.date, today);
        return (
          <li
            key={e.name}
            className="rounded-full border border-slate-200 bg-white px-4 py-1.5 text-slate-700"
            title={e.date}
          >
            {e.name} <strong className="font-mono text-slate-900">{label(days)}</strong>
            <span className="ml-1 text-xs text-slate-400">({e.date.slice(5).replace("-", "/")})</span>
          </li>
        );
      })}
    </ul>
  );
}
