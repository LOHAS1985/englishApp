import { useState } from "react";
import {
  DIFFICULTY_TARGET_PERCENT,
  fetchDifficultyStats,
  type DifficultyLevelStat,
  type DifficultyStat,
} from "../api/client";
import { TYPE_LABELS } from "../shared/exams";
import { useLoad } from "../shared/useLoad";

const LEVELS = [1, 2, 3, 4, 5];
/** 1〜2問の結果で色を付けないよう、弱点分析と同じ数以上解いたマスだけ色を付ける */
const MIN_ANSWERS = 5;
const WEAK_RATE = 70;

const GROUPS: { feature: DifficultyStat["feature"]; label: string }[] = [
  { feature: "grammar", label: "文法(Part 5)" },
  { feature: "vocab", label: "語彙(大問1)" },
  { feature: "reading", label: "読解" },
  { feature: "listening", label: "リスニング" },
];

/** 形式ごとの行をレベルごとに足し合わせる */
function sum(rows: DifficultyStat[]): DifficultyLevelStat[] {
  return LEVELS.map((level) =>
    rows.reduce(
      (total, row) => {
        const s = row.levels[level - 1];
        return {
          level,
          available: total.available + s.available,
          answered: total.answered + s.answered,
          correct: total.correct + s.correct,
        };
      },
      { level, available: 0, answered: 0, correct: 0 },
    ),
  );
}

/** 内訳の行は「リスニング」の下に並ぶので、名前からは省いてスマホの幅で折り返さないようにする */
const detailLabel = (type: string) => (TYPE_LABELS[type] ?? type).replace("リスニング ", "");

/** 難易度レベル別の正答率。読解とリスニングは合計の行を出し、形式ごとの内訳は開いて見る */
export default function DifficultySection() {
  const { data: report, error } = useLoad(fetchDifficultyStats);
  const [byType, setByType] = useState(false);

  if (error) return <p className="text-sm text-[#c0392b] mb-8">{error}</p>;
  if (!report) return null;

  return (
    <section className="mb-8" aria-label="難易度別の正答率">
      <div className="flex items-end justify-between gap-3 mb-1">
        <h2 className="font-bold text-xl text-slate-900">難易度別の正答率</h2>
        <button
          type="button"
          aria-pressed={byType}
          onClick={() => setByType(!byType)}
          className="shrink-0 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          {byType ? "内訳を閉じる" : "形式ごとに見る"}
        </button>
      </div>
      <p className="text-xs text-slate-500 mb-3">
        全期間。下の小さい数字は 正解数/解いた数。{MIN_ANSWERS}問以上で、{DIFFICULTY_TARGET_PERCENT}%以上は緑、
        {WEAK_RATE}%未満は赤
      </p>
      <div className="bg-white border border-slate-200 rounded-md overflow-x-auto">
        <table className="w-full table-fixed text-sm">
          <thead className="bg-slate-50 text-slate-500 text-xs">
            <tr>
              <th className="w-[28%] sm:w-[25%] text-left font-normal px-2 sm:px-4 py-2">難易度</th>
              {LEVELS.map((level) => (
                <th key={level} className="text-right font-normal px-1 sm:px-4 py-2 last:pr-2 sm:last:pr-4">
                  {level}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {GROUPS.map(({ feature, label }) => {
              const rows = report.items.filter((i) => i.feature === feature);
              if (rows.length === 0) return null;
              return [
                <Row key={feature} label={label} levels={sum(rows)} />,
                // 文法と語彙は形式が1つなので、内訳は出さない
                ...(byType && rows.length > 1
                  ? rows.map((r) => (
                      <Row key={r.type} label={detailLabel(r.type)} levels={r.levels} detail />
                    ))
                  : []),
              ];
            })}
          </tbody>
        </table>
      </div>
      {report.uncounted > 0 && (
        <p className="text-xs text-slate-500 mt-2">
          問題を入れ替えたなどで難易度が分からない解答 {report.uncounted}問は、数えていません
        </p>
      )}
    </section>
  );
}

function Row({ label, levels, detail = false }: { label: string; levels: DifficultyLevelStat[]; detail?: boolean }) {
  return (
    <tr className={`border-t border-slate-100 ${detail ? "bg-slate-50/60" : ""}`}>
      <th
        scope="row"
        className={`text-left px-2 sm:px-4 py-2 ${detail ? "font-normal text-xs text-slate-600 pl-4 sm:pl-7" : "font-semibold text-xs sm:text-sm"}`}
      >
        {label}
      </th>
      {levels.map((s) => (
        <Cell key={s.level} stat={s} />
      ))}
    </tr>
  );
}

function Cell({ stat }: { stat: DifficultyLevelStat }) {
  const className = "text-right px-1 sm:px-4 py-2 align-top last:pr-2 sm:last:pr-4";
  if (stat.available === 0 && stat.answered === 0) {
    return <td className={`${className} text-[10px] text-slate-400`}>なし</td>;
  }
  if (stat.answered === 0) {
    return (
      <td className={`${className} font-mono text-slate-400`} title={`まだ解いていません(${stat.available}問)`}>
        —
      </td>
    );
  }
  const rate = Math.round((stat.correct / stat.answered) * 100);
  const enough = stat.answered >= MIN_ANSWERS;
  const color = !enough
    ? "text-slate-500"
    : rate >= DIFFICULTY_TARGET_PERCENT
      ? "text-[#6a8a3e] font-semibold"
      : rate < WEAK_RATE
        ? "text-[#c0392b]"
        : "text-slate-900";
  return (
    <td className={className}>
      <span className={`block font-mono ${color}`}>{rate}%</span>
      <span className="block font-mono text-[10px] leading-tight text-slate-400">
        {stat.correct}/{stat.answered}
      </span>
    </td>
  );
}
