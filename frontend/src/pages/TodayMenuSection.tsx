import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { fetchStatsSummary } from "../api/client";
import Otter from "../shared/components/Otter";
import { loadSavedLevel, withLevel } from "../shared/level";
import {
  MENU_MINUTES,
  buildProvisionalMenu,
  buildTodayMenu,
  loadSavedMenu,
  refreshDone,
  saveLastSummary,
  saveMenu,
  todaySeed,
  type TodayMenu,
} from "../shared/todayMenu";

interface Loaded {
  menu: TodayMenu;
  /** 今日学習した時間(分) */
  todayMinutes: number;
}

/**
 * 最新の学習記録の取得状況。保存したメニューを先に出すので、取得の途中・失敗でもメニューは見える。
 * loading=取得中 / fresh=最新 / failed=取得に失敗した(保存した内容を出している)
 */
type Status = "loading" | "fresh" | "failed";

/**
 * 今日の保存済みのメニュー。あれば、サーバーの応答を待たずにすぐ出す(毎回の待ち時間をなくすため)。
 * 日付が変わって保存済みが無ければ、前回取得した記録から仮のメニューを作って出す
 * (サーバーが眠っていると取得に約1分かかり、その間メニューが出なかったため)
 */
function savedLoaded(): Loaded | null {
  const seed = todaySeed();
  const menu = loadSavedMenu(seed) ?? buildProvisionalMenu(seed);
  return menu ? { menu, todayMinutes: menu.todayMinutes ?? 0 } : null;
}

type Mode = "normal" | "quiet";

// 先頭が既定の表示(外出先で開くことが多いので、声を出さないメニューを先に出す)
const MODE_LABELS: Record<Mode, string> = {
  quiet: "スピーキングなし",
  normal: "通常",
};

/**
 * ホームの「今日の30分メニュー」。学習量が少ない技能・正答率が低い技能を優先して、
 * 4技能+語彙の5〜10分の課題を組み合わせる。声を出せない場所のために、スピーキングなしのメニューも並べて出す。
 * 同じ日のうちは同じメニューを出し、済んだ課題に印を付ける。
 */
export default function TodayMenuSection() {
  const navigate = useNavigate();
  const [loaded, setLoaded] = useState<Loaded | null>(savedLoaded);
  const [status, setStatus] = useState<Status>("loading");
  const [mode, setMode] = useState<Mode>("quiet");
  /** メニューを開いているか。最初は閉じておき、開いたときだけ課題を出す */
  const [open, setOpen] = useState(false);

  const load = useCallback(() => {
    fetchStatsSummary()
      .then((summary) => {
        const seed = todaySeed();
        const saved = loadSavedMenu(seed);
        // 仮のメニュー(前回の記録から作ったもの。今日が復習日の問題などが入っていない)は保存していないので、
        // 保存済みが無ければ最新の記録で作り直す
        const base = saved ? refreshDone(saved, summary) : buildTodayMenu(summary, seed);
        saveLastSummary(summary);
        const todayMinutes = Math.round(summary.today.seconds / 60);
        // 済みの印と学習時間を最新にして保存する。次に開いたときは、これを待たずに出す
        const menu = { ...base, todayMinutes };
        saveMenu(menu);
        setLoaded({ menu, todayMinutes });
        setStatus("fresh");
      })
      .catch(() => setStatus("failed"));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // 保存済みのメニューが無い日の最初の1回だけは、記録を取得してから作る
  if (!loaded && status === "failed") {
    return (
      <div className="mb-6 flex items-center gap-3 rounded-lg bg-white border border-slate-200 p-4 text-sm text-slate-600">
        <Otter size={48} mood="sleepy" className="shrink-0" />
        <span>今日のメニューを作れませんでした(サーバーが起動中の可能性があります)。
        <button
          onClick={() => {
            setStatus("loading");
            load();
          }}
          className="ml-2 text-[#2463a8] hover:underline"
        >
          もう一度試す
        </button>
        </span>
      </div>
    );
  }
  if (!loaded) {
    return (
      <div className="mb-6 flex items-center gap-3">
        <Otter size={40} className="shrink-0 motion-safe:animate-bounce" />
        <p className="text-sm text-slate-400">今日のメニューを作っています…</p>
      </div>
    );
  }

  const { menu, todayMinutes } = loaded;
  const plan = menu[mode];
  const progress = Math.min(100, Math.round((todayMinutes / MENU_MINUTES) * 100));
  const allDone = plan.tasks.length > 0 && plan.tasks.every((t) => t.done);

  return (
    <section className="mb-8 rounded-lg bg-white border border-slate-200 shadow-sm p-5">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div className="flex items-center gap-3">
          <Otter size={64} mood={allDone ? "happy" : "normal"} className="shrink-0" />
          <h2 className="font-serif text-xl text-slate-900">今日の{MENU_MINUTES}分メニュー</h2>
        </div>
        <span className="text-sm text-slate-600">
          今日の学習 <span className="font-mono font-semibold">{todayMinutes}</span> 分 / {MENU_MINUTES}分
          {status === "loading" && (
            <span className="ml-2 text-xs text-slate-400">
              {menu.provisional ? "前回の記録から仮に作成。最新の記録で作り直します…" : "更新中…"}
            </span>
          )}
          {status === "failed" && (
            <span className="ml-2 text-xs text-[#c0392b]">最新の状況を取得できませんでした(保存した内容を表示中)</span>
          )}
        </span>
        <button
          type="button"
          aria-expanded={open}
          aria-controls="today-menu-body"
          onClick={() => setOpen((v) => !v)}
          className="rounded-md border border-slate-200 px-3 py-1 text-sm text-[#2463a8] hover:bg-slate-50"
        >
          {open ? "閉じる ▲" : "開く ▼"}
        </button>
      </div>
      <div className="h-2 rounded-full bg-slate-100 mb-4" role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100}>
        <div className="h-2 rounded-full bg-[#5b9a3c]" style={{ width: `${progress}%` }} />
      </div>

      {open && (
      <div id="today-menu-body">
      {/* 声を出せない場所(電車内など)では、スピーキングを除いたメニューに切り替える */}
      <div className="mb-4 grid grid-cols-2 gap-2" role="tablist" aria-label="メニューの種類">
        {(Object.keys(MODE_LABELS) as Mode[]).map((m) => (
          <button
            key={m}
            role="tab"
            aria-selected={mode === m}
            onClick={() => setMode(m)}
            className={`rounded-md border px-3 py-2 text-left transition-colors ${
              mode === m ? "border-[#2463a8] bg-[#2463a8]/5" : "border-slate-200 hover:bg-slate-50"
            }`}
          >
            <span className="block text-sm font-semibold text-slate-900">{MODE_LABELS[m]}</span>
            <span className="block text-xs text-slate-500">約{menu[m].totalMinutes}分</span>
          </button>
        ))}
      </div>

      {plan.tasks.length === 0 ? (
        <p className="text-sm text-slate-600">今日のメニューを作れませんでした。</p>
      ) : (
        <ul className="space-y-1">
          {plan.tasks.map((t, i) => (
            <li key={t.id}>
              <button
                onClick={() => navigate(t.review ? t.path : withLevel(t.path, loadSavedLevel()))}
                className={`w-full text-left rounded-md border px-3 py-1.5 flex items-center gap-3 transition-colors hover:bg-slate-50 ${
                  t.review ? "border-l-4 border-l-[#c0392b] border-slate-200" : "border-slate-200"
                } ${t.done ? "bg-slate-50" : ""}`}
              >
                <span className="font-mono text-sm text-slate-400 w-4">{i + 1}</span>
                <span className={`flex-1 min-w-0 ${t.done ? "line-through text-slate-500" : "text-slate-900"}`}>
                  {t.label}
                  <span className="ml-2 text-xs text-slate-500">{t.note}</span>
                </span>
                <span className={t.done ? "text-sm text-[#5b9a3c] font-semibold" : "text-slate-500"}>
                  {t.done ? "済 ✓" : "→"}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {allDone && <p className="mt-3 text-xs text-slate-500">このメニューを全部終えました。</p>}
      </div>
      )}
    </section>
  );
}
