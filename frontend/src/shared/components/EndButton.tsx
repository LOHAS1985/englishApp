/**
 * 練習の「終了する」。どの画面も、解答(採点・答え・模範解答)が出た後だけ、「次の問題」の右隣に同じ見た目で置く
 * (解答の前に押せると、解きかけの問題が記録されないまま終わってしまうため)。
 */
export default function EndButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className="text-sm font-semibold text-slate-600 bg-white border border-slate-200 rounded px-5 py-3 hover:border-slate-400 transition-colors"
    >
      終了する
    </button>
  );
}
