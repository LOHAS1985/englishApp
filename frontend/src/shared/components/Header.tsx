import { useNavigate } from "react-router-dom";
import LevelBadge from "../../features/level/LevelBadge";
import BuildVersion from "./BuildVersion";
import HeaderMenu from "./HeaderMenu";

export default function Header() {
  const navigate = useNavigate();

  return (
    <header className="w-full bg-slate-700 shadow-sm border-b border-slate-600">
      <div className="max-w-[1200px] mx-auto w-full px-4 sm:px-6 py-4 flex items-center justify-between gap-3">
        <div className="min-w-0 flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <button
            onClick={() => navigate("/")}
            title="ホームへ戻る"
            className="inline-flex items-center gap-2 rounded-md border border-white/30 px-3 py-1.5 text-base sm:text-lg text-white hover:bg-white/10 transition-colors whitespace-nowrap"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M3 10.5 12 3l9 7.5" />
              <path d="M5 9.5V21h14V9.5" />
            </svg>
            英語学習アプリ
          </button>
          {/* 開いている版(作った commit と日時)。どの版を見ているかを確かめるため */}
          <BuildVersion />
        </div>

        <div className="flex items-center gap-2 sm:gap-3">
          <LevelBadge />
          <HeaderMenu />
        </div>
      </div>
    </header>
  );
}
