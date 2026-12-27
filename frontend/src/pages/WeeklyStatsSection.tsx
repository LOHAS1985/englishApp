import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import Otter from "../shared/components/Otter";
import { fetchStatsSummary, fetchStudyDay, type Skill, type StudyLogItem } from "../api/client";
import { practicePathOf, SKILL_COLORS, SKILL_LABELS, TYPE_LABELS } from "../shared/exams";
import {
  buildWeeklyReport,
  jstDate,
  loadSavedWeeklyReport,
  saveWeeklyReport,
  trendOf,
  WEAK_BELOW,
  WEAK_MIN_QUESTIONS,
  weakTypes,
  type WeakPeriod,
  type WeeklyAmount,
  type WeeklyDay,
  type WeeklyReport,
} from "../shared/weeklyReport";

/** 最新の取得状況。保存した内容を先に出すので、取得の途中・失敗でも表示は残る */
type Status = "loading" | "fresh" | "failed";

const SKILLS = Object.keys(SKILL_LABELS) as Skill[];

const percent = (rate: number) => `${Math.round(rate * 100)}%`;

/** 時間は分に統一して出す(学習していなければ「-」。1分に満たなければ1分) */
const formatMinutes = (seconds: number) => (seconds > 0 ? `${Math.max(1, Math.round(seconds / 60))}分` : "-");

/** 問題数(題)。学習していなければ「-」 */
const formatCount = (a: WeeklyAmount) => (a.count > 0 ? `${a.count}${a.unit}` : "-");

/**
 * ホームの「今週の学習」タブ。直近7日(今日を含む)に、何をどれだけ学習したかを
 * 技能別(時間・問題数・正答率)、日別(時間)、形式別(表)で出す。
 */
export default function WeeklyStatsSection() {
  const [report, setReport] = useState<WeeklyReport | null>(() => loadSavedWeeklyReport(jstDate()));
  const [status, setStatus] = useState<Status>("loading");
  /** 記録を開いている日(yyyy-MM-dd)。同じ日をもう一度押すと閉じる */
  const [openDate, setOpenDate] = useState<string | null>(null);

  useEffect(() => {
    fetchStatsSummary()
      .then((summary) => {
        const next = buildWeeklyReport(summary);
        saveWeeklyReport(next);
        setReport(next);
        setStatus("fresh");
      })
      .catch(() => setStatus("failed"));
  }, []);

  if (!report) {
    return (
      <div className="flex items-center gap-3">
        <Otter
          size={40}
          mood={status === "failed" ? "sleepy" : "normal"}
          className={`shrink-0 ${status === "failed" ? "" : "motion-safe:animate-bounce"}`}
        />
        <p className="text-sm text-slate-500">
          {status === "failed" ? "今週の学習を取得できませんでした。" : "今週の学習を読み込んでいます…"}
        </p>
      </div>
    );
  }

  const maxDaySeconds = Math.max(1, ...report.days.map((d) => d.totalSeconds));

  return (
    <section className="rounded-lg bg-white border border-slate-200 shadow-sm p-5" aria-label="今週の学習">
      <div className="flex flex-wrap items-baseline justify-between gap-2 mb-4">
        <h2 className="font-bold text-xl text-slate-900">今週の学習</h2>
        <span className="text-sm text-slate-600">
          直近7日の合計 <span className="font-semibold">{formatMinutes(report.totalSeconds)}</span>
          {status === "loading" && <span className="ml-2 text-xs text-slate-400">更新中…</span>}
          {status === "failed" && (
            <span className="ml-2 text-xs text-[#c0392b]">最新の状況を取得できませんでした(保存した内容を表示中)</span>
          )}
        </span>
      </div>

      {report.totalSeconds === 0 ? (
        <div className="flex items-center gap-3">
          <Otter size={56} className="shrink-0" />
          <p className="text-sm text-slate-600">この7日間は、まだ学習の記録がありません。</p>
        </div>
      ) : (
        <>
          <WeakFormats report={report} />
          <table aria-label="技能別" className="w-full text-sm mb-6">
            <thead>
              <tr className="text-left text-xs text-slate-500 border-b border-slate-200">
                <th className="py-1 pr-2 font-normal">技能</th>
                <th className="py-1 px-2 font-normal text-right">時間</th>
                <th className="py-1 px-2 font-normal text-right">問題数</th>
                <th className="py-1 pl-2 font-normal text-right">正答率</th>
              </tr>
            </thead>
            <tbody>
              {report.skills.map((s) => (
                <tr key={s.skill} className="border-b border-slate-100">
                  <td className="py-2 pr-2 text-slate-900">
                    <span className={`mr-2 inline-block h-2.5 w-2.5 rounded-full ${SKILL_COLORS[s.skill]}`} aria-hidden />
                    {SKILL_LABELS[s.skill]}
                  </td>
                  <td className="py-2 px-2 text-right font-mono text-slate-900">{formatMinutes(s.seconds)}</td>
                  <td className="py-2 px-2 text-right font-mono text-slate-700">{formatCount(s)}</td>
                  <td className="py-2 pl-2 text-right font-mono text-slate-700">
                    {s.accuracy === null ? "-" : percent(s.accuracy)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <h3 className="text-sm font-semibold text-slate-700 mb-2">
            日ごとの学習時間(分)<span className="ml-2 text-xs font-normal text-slate-500">日を押すと、その日の記録を見られます</span>
          </h3>
          <div className="flex items-end gap-2">
            {report.days.map((d) => (
              <button
                key={d.date}
                type="button"
                aria-pressed={openDate === d.date}
                aria-label={`${d.label}(${d.weekday})の記録`}
                onClick={() => setOpenDate(openDate === d.date ? null : d.date)}
                className={`flex-1 min-w-0 flex flex-col items-center rounded-md border p-1 transition-colors hover:bg-slate-100 ${
                  openDate === d.date ? "border-[#16233d] bg-slate-100" : "border-transparent"
                }`}
              >
                <span className="h-4 text-xs text-slate-600">{d.totalSeconds > 0 ? Math.round(d.totalSeconds / 60) : ""}</span>
                <div className="h-24 w-full flex flex-col-reverse rounded bg-slate-100 overflow-hidden">
                  {SKILLS.map((skill) => {
                    const seconds = d.seconds[skill] ?? 0;
                    return seconds > 0 ? (
                      <div
                        key={skill}
                        className={SKILL_COLORS[skill]}
                        style={{ height: `${(seconds / maxDaySeconds) * 100}%` }}
                        title={`${SKILL_LABELS[skill]} ${formatMinutes(seconds)}`}
                      />
                    ) : null;
                  })}
                </div>
                <span
                  className={`mt-1 text-center text-xs leading-tight ${d.isToday ? "font-bold text-slate-900" : "text-slate-500"}`}
                >
                  {d.label}
                  <span className="block">({d.weekday})</span>
                </span>
              </button>
            ))}
          </div>
          {openDate && <DayRecords key={openDate} day={report.days.find((d) => d.date === openDate)!} />}
          <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
            {SKILLS.map((skill) => (
              <li key={skill} className="flex items-center gap-1">
                <span className={`inline-block h-2.5 w-2.5 rounded-full ${SKILL_COLORS[skill]}`} aria-hidden />
                {SKILL_LABELS[skill]}
              </li>
            ))}
          </ul>

          {report.types.length > 0 && (
            <details className="mt-5">
              <summary className="cursor-pointer text-sm font-semibold text-slate-700">形式別の内訳</summary>
              <div className="mt-2 overflow-x-auto">
                <table aria-label="形式別" className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-xs text-slate-500 border-b border-slate-200">
                      <th className="py-1 pr-2 font-normal">形式</th>
                      <th className="py-1 px-2 font-normal text-right">時間</th>
                      <th className="py-1 px-2 font-normal text-right">問題数</th>
                      <th className="py-1 pl-2 font-normal text-right">正答率</th>
                    </tr>
                  </thead>
                  <tbody>
                    {report.types.map((t) => (
                      <tr key={t.type} className="border-b border-slate-100">
                        <td className="py-1.5 pr-2 text-slate-900">
                          <span className={`mr-2 inline-block h-2.5 w-2.5 rounded-full ${SKILL_COLORS[t.skill]}`} aria-hidden />
                          {t.label}
                        </td>
                        <td className="py-1.5 px-2 text-right font-mono text-slate-700">{formatMinutes(t.seconds)}</td>
                        <td className="py-1.5 px-2 text-right font-mono text-slate-700">{formatCount(t)}</td>
                        <td className="py-1.5 pl-2 text-right font-mono text-slate-700">
                          {t.accuracy === null ? "-" : percent(t.accuracy)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
          )}
        </>
      )}
    </section>
  );
}

/** 時刻(HH:mm)。createdAt は日本時間のまま来る(例: 2026-11-20T21:05:33) */
const timeOf = (createdAt: string) => createdAt.slice(11, 16);

/** 選んだ日の記録。何を・いつ・どれだけ・何問中何問できたかを、新しい順に出す */
function DayRecords({ day }: { day: WeeklyDay }) {
  const [items, setItems] = useState<StudyLogItem[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    fetchStudyDay(day.date)
      .then(setItems)
      .catch(() => setFailed(true));
  }, [day.date]);

  return (
    <div className="mt-4 rounded-md border border-slate-200 p-3" aria-label={`${day.label}の記録一覧`} aria-live="polite">
      <h3 className="mb-2 text-sm font-semibold text-slate-700">
        {day.label}({day.weekday})の記録
        {items && items.length > 0 && (
          <span className="ml-2 text-xs font-normal text-slate-500">
            {items.length}件・合計 {formatMinutes(items.reduce((sum, i) => sum + i.durationSeconds, 0))}
          </span>
        )}
      </h3>
      {failed ? (
        <p className="text-sm text-[#c0392b]">この日の記録を取得できませんでした。</p>
      ) : items === null ? (
        <p className="text-sm text-slate-400">読み込み中…</p>
      ) : items.length === 0 ? (
        <p className="text-sm text-slate-600">この日は、記録がありません。</p>
      ) : (
        <ul className="divide-y divide-slate-100">
          {items.map((i) => (
            <li key={i.id} className="flex items-center justify-between gap-3 py-1.5 text-sm">
              <span className="shrink-0 font-mono text-xs text-slate-400">{timeOf(i.createdAt)}</span>
              <span className="min-w-0 flex-1 truncate text-slate-900">{TYPE_LABELS[i.type] ?? i.type}</span>
              <span className="shrink-0 font-mono text-xs text-slate-600">
                {i.correct !== null && i.total !== null ? `${i.correct}/${i.total}・` : ""}
                {formatMinutes(i.durationSeconds)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

const PERIODS: { id: WeakPeriod; label: string }[] = [
  { id: "week", label: "今週" },
  { id: "month", label: "直近30日" },
];

/** 弱点(正答率が低い形式)。今週は母数が少ないので、直近30日にも切り替えられる。そのまま練習へ移れるようにする */
function WeakFormats({ report }: { report: WeeklyReport }) {
  const [period, setPeriod] = useState<WeakPeriod>("week");
  const weak = weakTypes(report, period);
  const periodLabel = PERIODS.find((p) => p.id === period)?.label ?? "";
  // 何をもって弱点とするかは、使いながら妥当かを確かめられるよう、基準をそのまま出す
  const criterion = `${WEAK_MIN_QUESTIONS[period]}問以上解いて正答率が${Math.round(WEAK_BELOW * 100)}%`;
  return (
    <div className="mb-6" aria-label="弱点">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-slate-700">弱点(正答率が低い形式)</h3>
        <div role="group" aria-label="期間" className="flex gap-1">
          {PERIODS.map((p) => (
            <button
              key={p.id}
              aria-pressed={p.id === period}
              onClick={() => setPeriod(p.id)}
              className={`rounded-full border px-3 py-1 text-xs font-semibold transition-colors ${
                p.id === period ? "border-[#16233d] bg-[#16233d] text-white" : "border-slate-200 bg-slate-100 text-slate-700 hover:border-slate-400"
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>
      {weak.length === 0 ? (
        <p className="text-sm text-slate-600">{criterion}を下回った形式は、{periodLabel}はありません。</p>
      ) : (
        <ul className="space-y-2">
          {weak.map((t) => {
            const path = practicePathOf(t.type);
            const count = period === "week" ? t.weekCount : t.monthCount;
            const accuracy = period === "week" ? t.weekAccuracy : t.monthAccuracy;
            const trend = trendOf(t);
            return (
              <li key={t.type} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-md border border-slate-200 px-3 py-2 text-sm">
                <span className="min-w-0 truncate text-slate-900">
                  <span className={`mr-2 inline-block h-2.5 w-2.5 rounded-full ${SKILL_COLORS[t.skill]}`} aria-hidden />
                  {t.label}
                </span>
                <span className="shrink-0 font-mono text-[#c0392b]">
                  {percent(accuracy ?? 0)}
                  <span className="text-slate-400">({count}問)</span>
                </span>
                {path && (
                  <Link to={path} className="shrink-0 text-[#2463a8] hover:underline">
                    練習する
                  </Link>
                )}
                {trend && (
                  <span className="basis-full text-xs text-slate-500">
                    それ以前 {percent(trend.prior)} → 直近7日 {percent(trend.week)}(
                    <span className={trend.delta > 0 ? "font-semibold text-[#6a8a3e]" : trend.delta < 0 ? "font-semibold text-[#c0392b]" : ""}>
                      {trend.delta > 0 ? `+${trend.delta}` : trend.delta}pt
                    </span>
                    )
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {weak.length > 0 && <p className="mt-2 text-xs text-slate-500">基準: {criterion}未満(最大3件)</p>}
    </div>
  );
}
