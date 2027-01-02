/** 重要語句の指定を切り替えるボタン(一覧と解答後で共通)。色(覚え具合)とは別の印 */
export default function ImportantButton({ value, onChange }: { value: boolean; onChange: (important: boolean) => void }) {
  return (
    <button
      type="button"
      aria-pressed={value}
      onClick={() => onChange(!value)}
      className={`shrink-0 text-xs font-normal rounded-full border px-3 py-1 transition-colors ${
        value
          ? "border-[#e6b800] bg-amber-50 text-slate-900"
          : "border-slate-300 bg-white text-slate-600 hover:bg-slate-100"
      }`}
    >
      {value ? "★ 重要語句" : "☆ 重要語句にする"}
    </button>
  );
}
