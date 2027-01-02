/** 一覧で語の横に出す水準(600点など) */
export default function LevelBadge({ label }: { label: string }) {
  return <span className="rounded border border-slate-300 px-1.5 text-xs font-semibold text-slate-500">{label}</span>;
}
