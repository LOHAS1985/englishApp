/** 一覧の語の左に置く星。★ が重要語句で、押すと指定・解除する */
export default function ImportantStar({ value, onChange }: { value: boolean; onChange: (important: boolean) => void }) {
  return (
    <button
      type="button"
      aria-label="重要語句"
      aria-pressed={value}
      title={value ? "重要語句を解除" : "重要語句にする"}
      onClick={() => onChange(!value)}
      className={`shrink-0 text-xl leading-none px-1 ${value ? "text-[#e6b800]" : "text-slate-400 hover:text-slate-700"}`}
    >
      {value ? "★" : "☆"}
    </button>
  );
}
