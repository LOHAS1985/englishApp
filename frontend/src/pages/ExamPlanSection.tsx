import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { fetchMockHistory } from "../api/client";
import {
  DEFAULT_EXAM_DATES,
  buildExamPlan,
  daysBetween,
  jstToday,
  loadExamDates,
  mockDay,
  saveExamDates,
  type ExamDates,
  type MockDates,
  type PlanEvent,
} from "../shared/examPlan";

/** 最初に出す予定の数(残りは「すべての予定」で開く) */
const SHOWN_EVENTS = 4;

const KIND_STYLE: Record<PlanEvent["kind"], string> = {
  exam: "border-l-[#c0392b]",
  deadline: "border-l-[#d4a017]",
  mock: "border-l-[#2463a8]",
  result: "border-l-slate-300",
};

const DATE_FIELDS: { key: keyof ExamDates; label: string }[] = [
  { key: "toeic", label: "TOEIC L&R" },
  { key: "eikenFirst", label: "英検 一次" },
  { key: "eikenSecond", label: "英検 二次" },
];

const shortDate = (date: string) => {
  const [, m, d] = date.split("-");
  const weekday = "日月火水木金土"[new Date(`${date}T00:00:00Z`).getUTCDay()];
  return `${Number(m)}/${Number(d)}(${weekday})`;
};

function leftLabel(today: string, date: string) {
  const left = daysBetween(today, date);
  return left === 0 ? "今日" : `あと${left}日`;
}

/**
 * ホームの「試験までの計画」。試験日までの日数・今の時期の方針・次の予定(申込締切・模試・試験)を出す。
 * 模試の済みは模試の履歴から判断する(取得を待たずに計画は出す)。
 */
export default function ExamPlanSection() {
  const navigate = useNavigate();
  const [dates, setDates] = useState<ExamDates>(loadExamDates);
  const [mocks, setMocks] = useState<MockDates>({ toeic: [], eiken: [] });
  const [showAll, setShowAll] = useState(false);
  const [editing, setEditing] = useState(false);
  const today = jstToday();

  useEffect(() => {
    let cancelled = false;
    Promise.all([fetchMockHistory("toeic"), fetchMockHistory("eiken")])
      .then(([toeic, eiken]) => {
        if (!cancelled) setMocks({ toeic: toeic.map((m) => mockDay(m.createdAt)), eiken: eiken.map((m) => mockDay(m.createdAt)) });
      })
      .catch(() => {
        // 取れなければ済みの印を付けないだけ
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const plan = useMemo(() => buildExamPlan(today, dates, mocks), [today, dates, mocks]);
  const exams = plan.events.filter((e) => e.kind === "exam");
  const shown = showAll ? plan.events : plan.events.slice(0, SHOWN_EVENTS);

  const changeDate = (key: keyof ExamDates, value: string) => {
    if (!value) return;
    const next = { ...dates, [key]: value };
    setDates(next);
    saveExamDates(next);
  };

  return (
    <section aria-label="試験までの計画" className="mb-6 rounded-lg bg-white border border-slate-200 shadow-sm p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2 mb-3">
        <h2 className="text-lg font-bold text-slate-900">試験までの計画</h2>
        <button onClick={() => setEditing((v) => !v)} className="text-sm text-[#2463a8] hover:underline" aria-expanded={editing}>
          {editing ? "試験日の変更を閉じる" : "試験日を変える"}
        </button>
      </div>

      {exams.length > 0 && (
        <ul className="mb-4 grid grid-cols-1 gap-2 sm:grid-cols-3">
          {exams.map((e) => (
            <li key={e.id} className="rounded-md border border-slate-200 px-3 py-2">
              <span className="block text-xs text-slate-500">{e.label}</span>
              <span className="block text-sm text-slate-700">{shortDate(e.date)}</span>
              <span className="block font-mono text-xl font-semibold text-slate-900">{leftLabel(today, e.date)}</span>
            </li>
          ))}
        </ul>
      )}

      <div className="mb-4 rounded-md bg-slate-50 border border-slate-200 px-3 py-2">
        <p className="text-sm font-semibold text-slate-900">今の時期: {plan.phase.title}</p>
        <p className="text-sm text-slate-600">{plan.phase.advice}</p>
      </div>

      {shown.length > 0 && (
        <ol className="space-y-1" aria-label="次の予定">
          {shown.map((e) => (
            <li key={e.id} className={`flex flex-wrap items-center gap-x-3 gap-y-1 rounded-md border border-slate-200 border-l-4 px-3 py-1.5 ${KIND_STYLE[e.kind]}`}>
              <span className="w-24 shrink-0 text-sm text-slate-600">{shortDate(e.date)}</span>
              <span className={`flex-1 min-w-0 text-sm ${e.done ? "line-through text-slate-500" : "text-slate-900"}`}>
                {e.label}
                {e.note && <span className="ml-2 text-xs text-slate-500">{e.note}</span>}
              </span>
              {e.done ? (
                <span className="text-sm font-semibold text-[#5b9a3c]">済 ✓</span>
              ) : e.path ? (
                <button onClick={() => navigate(e.path!)} className="text-sm text-[#2463a8] hover:underline">
                  解く →
                </button>
              ) : (
                <span className="text-xs text-slate-500">{leftLabel(today, e.date)}</span>
              )}
            </li>
          ))}
        </ol>
      )}
      {plan.events.length > SHOWN_EVENTS && (
        <button onClick={() => setShowAll((v) => !v)} className="mt-2 text-sm text-[#2463a8] hover:underline">
          {showAll ? "閉じる" : `すべての予定(${plan.events.length}件)`}
        </button>
      )}

      {editing && (
        <div className="mt-4 border-t border-slate-200 pt-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {DATE_FIELDS.map((f) => (
              <label key={f.key} className="text-sm text-slate-700">
                {f.label}
                <input
                  type="date"
                  value={dates[f.key]}
                  onChange={(e) => changeDate(f.key, e.target.value)}
                  className="mt-1 block w-full rounded border border-slate-300 px-2 py-1.5 text-sm"
                />
              </label>
            ))}
          </div>
          <p className="mt-2 text-xs text-slate-500">
            初期値は公式サイトの日程(2026-12-05 に確認): TOEIC 1/24、英検 2026年度第3回 一次 1/24(準1級は午前)・二次 A日程 2/28(満21歳以上)。
            申込締切と結果の公開日は、公式の日程の回だけ出します。
          </p>
          <button
            onClick={() => {
              setDates(DEFAULT_EXAM_DATES);
              saveExamDates(null);
            }}
            className="mt-2 text-sm text-[#2463a8] hover:underline"
          >
            公式の日程に戻す
          </button>
        </div>
      )}
    </section>
  );
}
