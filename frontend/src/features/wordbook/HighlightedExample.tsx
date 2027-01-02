/** 例文の中の出題した語(変化形)を色付きの太字にする。語が分からなければそのまま出す */
export default function HighlightedExample({
  text,
  word,
  className = "",
}: {
  text: string;
  word?: string | null;
  className?: string;
}) {
  const escaped = word?.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const parts = escaped ? text.split(new RegExp(`\\b(${escaped})\\b`, "i")) : [text];
  return (
    <p className={className}>
      {parts.map((part, i) =>
        i % 2 === 1 ? (
          <strong key={i} className="font-semibold text-[#2463a8]">
            {part}
          </strong>
        ) : (
          part
        ),
      )}
    </p>
  );
}
