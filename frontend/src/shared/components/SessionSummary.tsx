import { accuracyPercent, formatStudyTime, type Tally } from "../sessionTally";
import type { XpGain } from "../useSessionXp";
import Otter from "./Otter";

interface Props {
  tally: Tally;
  /** 正解数の後ろに添える補足(例: 3セット) */
  extra?: string;
  /** 今回の練習で増えた経験値(渡さなければ出さない) */
  xp?: XpGain;
  /** 正誤のない練習(ライティング・スピーキング・物語)。正答率は出さず、この単位で回数を出す(例: 「添削」) */
  outputUnit?: string;
  onContinue: () => void;
  onHome: () => void;
}

/** 「終了する」を押したときの、今回の練習のまとめ。1日30分の達成感と、弱点の確認のために出す */
export default function SessionSummary({ tally, extra, xp, outputUnit, onContinue, onHome }: Props) {
  const accuracy = accuracyPercent(tally);
  return (
    <div role="status" aria-live="polite">
      <div className="mb-2 flex justify-center">
        <Otter size={120} mood="happy" />
      </div>
      <h2 className="font-serif text-xl text-slate-900 mb-4">今回の練習</h2>
      <dl className={`grid gap-3 mb-4 ${outputUnit ? "grid-cols-2" : "grid-cols-3"}`}>
        <div className="border border-slate-200 rounded p-3">
          <dt className="text-xs text-slate-500">{outputUnit ? "取り組んだ数" : "解いた数"}</dt>
          <dd className="font-mono text-xl font-semibold text-slate-900">
            {tally.answered}
            {outputUnit ?? "問"}
          </dd>
        </div>
        {!outputUnit && (
          <div className="border border-slate-200 rounded p-3">
            <dt className="text-xs text-slate-500">正答率</dt>
            <dd className="font-mono text-xl font-semibold text-slate-900">
              {accuracy === null ? "-" : `${accuracy}%`}
            </dd>
          </div>
        )}
        <div className="border border-slate-200 rounded p-3">
          <dt className="text-xs text-slate-500">時間</dt>
          <dd className="font-mono text-xl font-semibold text-slate-900">{formatStudyTime(tally.seconds)}</dd>
        </div>
      </dl>
      {xp && xp.state !== "none" && (
        <p className="border border-[#8fae4e] bg-[#f2f7ea] rounded p-3 mb-4 text-slate-900" data-testid="session-xp">
          <span className="text-xs text-slate-500 mr-2">獲得経験値</span>
          {xp.state === "loading" && <span className="text-sm text-slate-500">集計中…</span>}
          {xp.state === "failed" && <span className="text-sm text-slate-500">取得できませんでした(記録は後で送られます)</span>}
          {xp.state === "done" && (
            <>
              <span className="font-mono text-xl font-semibold">+{xp.gained} XP</span>
              <span className="ml-3 text-sm text-slate-600">
                Lv.{xp.level}
                {xp.levelUp ? " レベルアップ!" : ""}
              </span>
            </>
          )}
        </p>
      )}
      {!outputUnit && (
        <p className="text-sm text-slate-600 mb-6">
          {tally.correct} / {tally.answered} 問正解{extra ? `(${extra})` : ""}
        </p>
      )}
      <div className="flex gap-3">
        <button
          onClick={onHome}
          className="text-sm font-semibold text-white bg-[#16233d] rounded px-5 py-3 hover:bg-[#23365c] transition-colors"
        >
          ホームへ
        </button>
        <button
          onClick={onContinue}
          className="text-sm font-semibold text-slate-600 bg-white border border-slate-200 rounded px-5 py-3 hover:border-slate-400 transition-colors"
        >
          続ける
        </button>
      </div>
    </div>
  );
}
