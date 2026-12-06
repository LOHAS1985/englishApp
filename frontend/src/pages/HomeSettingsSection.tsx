import { useState } from "react";
import { loadHomeSettings, saveHomeSettings, type HomeSettings } from "../shared/homeSettings";

/** マイページの「ホームの表示」。今日のメニューの表示を切り替える(この端末のブラウザに保存)。試験日は、ホームの「試験までの計画」で直す */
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
      <div className="bg-white border border-slate-200 rounded-md p-5">
        <label className="flex items-center gap-3 text-sm text-slate-800">
          <input
            type="checkbox"
            checked={settings.showTodayMenu}
            onChange={(e) => update({ showTodayMenu: e.target.checked })}
            className="h-4 w-4"
          />
          ホームに「今日の30分メニュー」を表示する(初期は非表示)
        </label>
      </div>
    </section>
  );
}
