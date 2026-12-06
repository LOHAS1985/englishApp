import { Link } from "react-router-dom";
import Otter from "../../shared/components/Otter";
import type { MockPartScore, MockResult, MockSectionScore, MockWritingScore } from "../../api/client";
import { TYPE_LABELS } from "../../shared/exams";
import { byWeakest } from "./mockFormat";

/** 推定点と目標(930 点)の差。プラスなら目標を上回っている */
const diffText = (value: number, target: number) => (value >= target ? `+${value - target}` : `${value - target}`);

/**
 * 模試の結果。推定点は仮の換算による参考値なので、どの画面でも「参考値」と分かる書き方にする。
 */
export default function MockResultView({ result, onRetry }: { result: MockResult; onRetry: () => void }) {
  const eiken = result.exam === "eiken";
  // 間違えた設問は、練習と同じ解答記録として保存され、復習(間違えた問題の一覧)に入る
  const mistakes = result.parts.reduce((n, p) => n + (p.total - p.correct), 0);
  return (
    <div>
      <h1 className="font-serif text-2xl text-slate-900 mb-6">模試の結果</h1>
      <div className="mb-6 flex justify-center">
        <Otter size={96} mood="happy" />
      </div>
      {eiken ? (
        <EikenSummary result={result} />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-6">
          <ScoreCard label="リスニング" score={result.listening} />
          <ScoreCard label="リーディング" score={result.reading} />
          <div className="border border-slate-200 rounded-md p-4 bg-slate-50">
            <p className="text-xs text-slate-500">合計(推定・参考値)</p>
            <p className="font-mono text-3xl font-semibold text-slate-900 mt-1">{result.estimatedTotal}</p>
            <p className="text-xs text-slate-500 mt-1">
              目標 {result.targetTotal} 点(差 <span className="font-mono">{diffText(result.estimatedTotal, result.targetTotal)}</span>)
            </p>
          </div>
        </div>
      )}
      <h2 className="font-serif text-lg text-slate-900 mb-1">形式ごとの正解数</h2>
      <p className="text-xs text-slate-500 mb-2">正答率が低い形式から並べています</p>
      <table className="w-full text-sm mb-4">
        <tbody>
          {byWeakest(result.parts).map((p, i) => (
            <PartRow key={p.type} part={p} weakest={i === 0 && p.correct < p.total} />
          ))}
        </tbody>
      </table>
      {mistakes > 0 && (
        <p className="text-sm text-slate-700 mb-6">
          間違えた問題 <span className="font-mono font-semibold">{mistakes}</span> 問は、復習の対象に入りました。
          <Link to="/mistakes" className="ml-2 text-[#2463a8] hover:underline">
            間違えた問題を見る
          </Link>
        </p>
      )}

      <div className="flex flex-wrap gap-3">
        <button
          onClick={onRetry}
          className="text-sm font-semibold text-white bg-[#16233d] rounded px-5 py-3 hover:bg-[#23365c] transition-colors"
        >
          もう一度(新しい模試)
        </button>
        <Link
          to="/mypage"
          className="text-sm font-semibold text-slate-800 border border-slate-300 rounded px-5 py-3 hover:border-[#8fae4e] transition-colors"
        >
          マイページで推移を見る
        </Link>
      </div>
    </div>
  );
}

/** 英検: 筆記(語彙・長文)とリスニングの正答率、ライティングの得点。合格の目安(正答率)は参考値 */
function EikenSummary({ result }: { result: MockResult }) {
  const writing = result.writing ?? [];
  const scored = writing.filter((w) => w.scored);
  const writingScore = scored.reduce((sum, w) => sum + w.score, 0);
  const writingMax = scored.reduce((sum, w) => sum + w.max, 0);
  return (
    <div className="mb-6">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-4">
        <RateCard label="筆記(語彙・長文)" score={result.reading} />
        <RateCard label="リスニング" score={result.listening} />
        <div className="border border-slate-200 rounded-md p-4 bg-slate-50">
          <p className="text-xs text-slate-500">ライティング</p>
          <p className="font-mono text-3xl font-semibold text-slate-900 mt-1">
            {scored.length === 0 ? "—" : writingScore}
            {scored.length > 0 && <span className="text-sm text-slate-400"> / {writingMax}</span>}
          </p>
          <p className="text-xs text-slate-500 mt-1">要約・意見論述 各16点満点</p>
        </div>
      </div>
      <p className="text-sm text-slate-700 mb-4">
        正答率(筆記・リスニングの合計){" "}
        <span className="font-mono font-semibold">{result.estimatedTotal}%</span>
        <span className="text-slate-500">(合格の目安 {result.targetTotal}%・参考値)</span>
      </p>
      {writing.length > 0 && (
        <table className="w-full text-sm">
          <tbody>
            {writing.map((w) => (
              <WritingRow key={w.type} writing={w} />
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

function RateCard({ label, score }: { label: string; score: MockSectionScore }) {
  const reached = score.estimated >= score.target;
  return (
    <div className="border border-slate-200 rounded-md p-4">
      <p className="text-xs text-slate-500">{label}</p>
      <p className="font-mono text-3xl font-semibold text-slate-900 mt-1">{score.estimated}%</p>
      <p className="text-xs text-slate-500 mt-1">
        目安 {score.target}%({reached ? <span className="text-[#6a8a3e] font-semibold">到達</span> : `あと ${score.target - score.estimated} 点`})
      </p>
      <p className="text-xs text-slate-500 mt-2">
        正解 <span className="font-mono">{score.correct} / {score.total}</span>
      </p>
    </div>
  );
}

function WritingRow({ writing }: { writing: MockWritingScore }) {
  return (
    <tr className="border-b border-slate-100 align-top">
      <td className="py-2 pr-3">
        {TYPE_LABELS[writing.type] ?? writing.type}
        <span className="block text-xs text-slate-500">{writing.title}</span>
      </td>
      <td className="py-2 font-mono text-right whitespace-nowrap">
        {writing.scored ? `${writing.score} / ${writing.max}` : "採点なし"}
        {writing.note && <span className="block text-xs text-slate-500 font-sans whitespace-normal">{writing.note}</span>}
      </td>
    </tr>
  );
}

function ScoreCard({ label, score }: { label: string; score: MockSectionScore }) {
  const rate = score.total > 0 ? Math.round((score.correct / score.total) * 100) : 0;
  return (
    <div className="border border-slate-200 rounded-md p-4">
      <p className="text-xs text-slate-500">{label}(推定・参考値)</p>
      <p className="font-mono text-3xl font-semibold text-slate-900 mt-1">{score.estimated}</p>
      <p className="text-xs text-slate-500 mt-1">
        目標 {score.target}(差 <span className="font-mono">{diffText(score.estimated, score.target)}</span>)
      </p>
      <p className="text-xs text-slate-500 mt-2">
        正解 <span className="font-mono">{score.correct} / {score.total}</span>({rate}%)
      </p>
    </div>
  );
}

function PartRow({ part, weakest }: { part: MockPartScore; weakest: boolean }) {
  const rate = part.total > 0 ? Math.round((part.correct / part.total) * 100) : 0;
  return (
    <tr className="border-b border-slate-100">
      <td className="py-2 pr-3">
        {TYPE_LABELS[part.type] ?? part.type}
        {weakest && <span className="ml-2 rounded bg-[#fbeceb] px-1.5 py-0.5 text-xs text-[#c0392b]">最も低い</span>}
      </td>
      <td className="py-2 pr-3 font-mono text-right">
        {part.correct} / {part.total}
      </td>
      <td className="py-2 font-mono text-right text-slate-500">{rate}%</td>
    </tr>
  );
}
