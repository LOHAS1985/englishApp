/**
 * 長文読解の設問の選択肢を開閉するボタン(PC の幅だけ。選択肢は最初は開いている)。
 * 閉じたあとも、選んだ記号はボタンの左に出す。
 */
export default function ChoiceToggle({
  open,
  onToggle,
  selected,
  label,
}: {
  open: boolean;
  onToggle: () => void;
  /** 画面に出ている選択中の記号(未解答は空) */
  selected: string;
  /** どの設問のボタンかを読み上げに伝える */
  label: string;
}) {
  return (
    <span className="hidden shrink-0 items-center gap-2 lg:flex">
      {!open && selected && <span className="font-mono text-xs font-semibold text-slate-600">選択: ({selected})</span>}
      <button
        type="button"
        aria-expanded={open}
        aria-label={`${label}の選択肢を${open ? "閉じる" : "開く"}`}
        onClick={onToggle}
        className="rounded border border-slate-300 px-2 py-1 text-xs font-semibold text-slate-500 hover:bg-slate-50"
      >
        {open ? "▲ 閉じる" : "▼ 開く"}
      </button>
    </span>
  );
}
