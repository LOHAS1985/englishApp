import { useNavigate } from "react-router-dom";

/** 「重要語句だけを解く」の欄(単語帳・イディオムのメニューで共通)。指定が無い間は押せない */
export default function ImportantMenu({
  count,
  items,
  noun,
}: {
  count: number;
  items: { label: string; path: string }[];
  /** 数え方の後ろに付ける言葉(「語」「個」) */
  noun: string;
}) {
  const navigate = useNavigate();
  return (
    <section className="mb-8" aria-labelledby="important-heading">
      <h2 id="important-heading" className="font-bold text-lg mb-1">
        ★ 重要語句だけを解く
      </h2>
      <p className="text-sm text-slate-500 mb-3">
        {count > 0
          ? `指定した重要語句 ${count} ${noun}から出題します`
          : "一覧か解答後の画面で重要語句に指定すると、ここで解けます"}
      </p>
      <div className="grid grid-cols-2 gap-3">
        {items.map((item) => (
          <button
            key={item.path}
            aria-label={`重要語句の${item.label}`}
            disabled={count === 0}
            onClick={() => navigate(item.path)}
            className="rounded-lg bg-white border border-slate-200 shadow-sm p-4 font-semibold text-slate-900 hover:bg-slate-100 disabled:opacity-40 disabled:pointer-events-none transition-colors"
          >
            {item.label}
          </button>
        ))}
      </div>
    </section>
  );
}
