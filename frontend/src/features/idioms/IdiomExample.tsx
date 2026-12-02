import { splitEmphasis } from "./idiomRules";

/** 例文。語句(**…** の部分)を太字にする */
export default function IdiomExample({ example, className = "" }: { example: string; className?: string }) {
  return (
    <p className={className}>
      {splitEmphasis(example).map((part, i) =>
        part.bold ? (
          <strong key={i} className="font-semibold text-slate-900">
            {part.text}
          </strong>
        ) : (
          <span key={i}>{part.text}</span>
        ),
      )}
    </p>
  );
}
