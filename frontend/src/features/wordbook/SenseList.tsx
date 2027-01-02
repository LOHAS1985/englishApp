/**
 * 品詞ごとの主な意味。出題の意味(例: remedy の名詞「改善策」)だけを見て、
 * ほかの品詞・意味(動詞「を改善する」)が無いと思い込まないように並べて出す。
 * large は辞書・解答後の画面で、動詞・名詞の意味を目立たせる(利用者の要望)
 */
export default function SenseList({
  senses,
  className = "",
  large = false,
}: {
  senses?: { pos: string | null; meaningJa: string }[];
  className?: string;
  large?: boolean;
}) {
  if (!senses || senses.length === 0) return null;
  return (
    <dl className={`space-y-2 ${className}`} aria-label="品詞ごとの主な意味">
      {senses.map((s) => (
        <div key={s.pos ?? ""} className="flex items-baseline gap-2">
          {s.pos && (
            <dt className="shrink-0 rounded-md border border-[#2463a8] px-2 text-xs font-semibold leading-5 text-[#2463a8]">
              {s.pos}
            </dt>
          )}
          <dd className={large ? "text-lg font-semibold leading-relaxed text-slate-900" : "text-sm text-slate-700"}>
            {s.meaningJa}
          </dd>
        </div>
      ))}
    </dl>
  );
}
