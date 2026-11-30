import { fetchStatsSummary } from "../api/client";
import { eikenProgress } from "../shared/eikenProgress";
import { useLoad } from "../shared/useLoad";

/** 英検準1級までの進み具合。区分ごとの直近30日の正答率・得点率と、合格の目安までの差 */
export default function EikenProgressSection() {
  const { data: summary, error } = useLoad(fetchStatsSummary);

  if (error) return <p className="text-sm text-[#c0392b] mb-8">{error}</p>;
  if (!summary) return null;
  const rows = eikenProgress(summary);

  return (
    <section className="mb-8" aria-label="英検の進み具合">
      <h2 className="font-serif text-xl text-slate-900 mb-1">英検 準1級までの進み具合</h2>
      <p className="text-xs text-slate-500 mb-3">直近30日・合格の目安は参考値</p>
      <div className="bg-white border border-slate-200 rounded-md overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-slate-500 text-xs">
            <tr>
              <th className="text-left font-normal px-4 py-2">区分</th>
              <th className="text-right font-normal px-4 py-2">解いた数</th>
              <th className="text-right font-normal px-4 py-2">正答率・得点率</th>
              <th className="text-right font-normal px-4 py-2">目安</th>
              <th className="text-right font-normal px-4 py-2">目安まで</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ area, percent, answered, target }) => (
              <tr key={area.key} className="border-t border-slate-100">
                <td className="px-4 py-2">
                  <span className="text-xs text-slate-500 mr-2">{area.stage}</span>
                  <span className="font-semibold">{area.label}</span>
                </td>
                <td className="px-4 py-2 text-right font-mono">{answered}</td>
                <td className="px-4 py-2 text-right font-mono">{percent === null ? "—" : `${percent}%`}</td>
                <td className="px-4 py-2 text-right font-mono">{target}%</td>
                <td className="px-4 py-2 text-right">
                  {percent === null ? (
                    <span className="text-slate-500">まだ解いていません</span>
                  ) : percent >= target ? (
                    <span className="text-[#6a8a3e] font-semibold">到達</span>
                  ) : (
                    <span>あと {target - percent} 点</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
