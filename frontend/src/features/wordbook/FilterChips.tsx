import type { WordbookColor } from "../../api/client";
import { COLOR_LABELS, FILTER_LABELS } from "./wordbookRules";

type Filter = WordbookColor | "ALL" | "IMPORTANT" | "DUE" | "UNSEEN";

const DOT: Record<WordbookColor, string> = {
  NONE: "bg-white border-slate-400",
  BLUE: "bg-[#2463a8] border-[#2463a8]",
  YELLOW: "bg-[#e6b800] border-[#e6b800]",
  RED: "bg-[#c0392b] border-[#c0392b]",
};

/** 画面に出す短い言い方(読み上げの名前は長い言い方のまま) */
const SHORT = { ALL: "すべて", IMPORTANT: "★", DUE: "復習", UNSEEN: "未学習" };

const isColor = (f: Filter): f is WordbookColor => f in DOT;

/** 一覧の絞り込み(単語帳・イディオムで共通)。色は丸と数で出す */
export default function FilterChips<F extends Filter>({
  filters,
  value,
  onChange,
  countOf,
}: {
  filters: F[];
  value: F;
  onChange: (filter: F) => void;
  countOf: (filter: F) => number;
}) {
  return (
    <div className="flex flex-wrap gap-2 mb-3">
      {filters.map((f) => {
        const count = countOf(f);
        const label = isColor(f) ? COLOR_LABELS[f] : FILTER_LABELS[f as keyof typeof FILTER_LABELS];
        return (
          <button
            key={f}
            type="button"
            onClick={() => onChange(f)}
            aria-pressed={value === f}
            aria-label={`${label} ${count}`}
            title={label}
            className={`inline-flex items-center gap-1 text-sm rounded-full border px-3 py-1 transition-colors ${
              value === f ? "border-slate-900 bg-slate-900 text-white" : "border-slate-300 hover:bg-slate-100"
            }`}
          >
            {isColor(f) ? <span aria-hidden className={`h-3 w-3 rounded-full border ${DOT[f]}`} /> : SHORT[f as keyof typeof SHORT]}
            {count}
          </button>
        );
      })}
    </div>
  );
}
