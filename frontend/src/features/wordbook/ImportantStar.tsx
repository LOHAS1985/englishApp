/** 重要語句の星(一覧の語の左、解答後の画面)。★ が重要語句で、押すと指定・解除する */
export default function ImportantStar({
  value,
  onChange,
  large = false,
}: {
  value: boolean;
  onChange: (important: boolean) => void;
  large?: boolean;
}) {
  return (
    <button
      type="button"
      aria-label="重要語句"
      aria-pressed={value}
      title={value ? "重要語句を解除" : "重要語句にする"}
      onClick={() => onChange(!value)}
      className={`shrink-0 leading-none px-1 ${large ? "text-3xl" : "text-xl"} ${
        value ? "text-[#e6b800]" : "text-slate-400 hover:opacity-70"
      }`}
    >
      {value ? "★" : "☆"}
    </button>
  );
}
