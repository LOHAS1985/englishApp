import { HOME_TABS, type HomeTab } from "../shared/homeTabs";

/** ホームのタブの見出し。スマホでも3つが1行に収まるよう、等分に並べる */
export default function HomeTabs({ tab, onChange }: { tab: HomeTab; onChange: (tab: HomeTab) => void }) {
  return (
    <div role="tablist" aria-label="ホームの表示" className="mb-4 grid grid-cols-3 gap-1 rounded-lg bg-slate-200 p-1">
      {HOME_TABS.map((t) => {
        const selected = t.id === tab;
        return (
          <button
            key={t.id}
            role="tab"
            id={`home-tab-${t.id}`}
            aria-selected={selected}
            aria-controls="home-tabpanel"
            onClick={() => onChange(t.id)}
            className={`rounded-md px-2 py-2.5 text-sm font-semibold transition-colors sm:py-2 ${
              selected ? "bg-white text-slate-900 shadow-sm" : "text-slate-600 hover:text-slate-900"
            }`}
          >
            {t.label}
          </button>
        );
      })}
    </div>
  );
}
