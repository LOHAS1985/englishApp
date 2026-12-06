import { useState } from "react";
import { loadHomeSettings, saveHomeSettings, type HomeSettings } from "../shared/homeSettings";

/** マイページの「ホームの表示」。今日のメニューの表示と、ホームに出す試験日の設定(この端末のブラウザに保存) */
export default function HomeSettingsSection() {
  const [settings, setSettings] = useState<HomeSettings>(loadHomeSettings);

  const update = (patch: Partial<HomeSettings>) => {
    const next = { ...settings, ...patch };
    setSettings(next);
    saveHomeSettings(next);
  };

  return (
    <section className="mb-8" aria-label="ホームの表示">
      <h2 className="font-serif text-xl text-slate-900 mb-3">ホームの表示</h2>
      <div className="bg-white border border-slate-200 rounded-md p-5 space-y-4">
        <label className="flex items-center gap-3 text-sm text-slate-800">
          <input
            type="checkbox"
            checked={settings.showTodayMenu}
            onChange={(e) => update({ showTodayMenu: e.target.checked })}
            className="h-4 w-4"
          />
          ホームに「今日の30分メニュー」を表示する(初期は非表示)
        </label>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="text-sm text-slate-800">
            TOEIC の受験日
            <input
              type="date"
              value={settings.toeicDate}
              onChange={(e) => e.target.value && update({ toeicDate: e.target.value })}
              className="mt-1 block w-full border border-slate-300 rounded px-3 py-2"
            />
          </label>
          <label className="text-sm text-slate-800">
            英検準1級(2027年第1回・一次)の試験日
            <input
              type="date"
              value={settings.eikenDate}
              onChange={(e) => e.target.value && update({ eikenDate: e.target.value })}
              className="mt-1 block w-full border border-slate-300 rounded px-3 py-2"
            />
          </label>
        </div>
        <p className="text-xs text-slate-500">
          英検は2027年第1回の一次試験(本会場)の日付です。変更があったときは、ここで直してください。
        </p>
      </div>
    </section>
  );
}
