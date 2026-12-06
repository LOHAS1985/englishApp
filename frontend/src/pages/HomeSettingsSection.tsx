import { useState } from "react";
import { DEFAULT_EXAM_DATES, loadExamDates, saveExamDates, type ExamDates } from "../shared/examDates";
import { loadHomeSettings, saveHomeSettings, type HomeSettings } from "../shared/homeSettings";

const DATE_FIELDS: { key: keyof ExamDates; label: string }[] = [
  { key: "toeic", label: "TOEIC の受験日" },
  { key: "eikenFirst", label: "英検 一次試験の日" },
  { key: "eikenSecond", label: "英検 二次試験の日" },
];

/** マイページの「ホームの表示」。今日のメニューの表示と、ホームに出す試験日の設定(この端末のブラウザに保存) */
export default function HomeSettingsSection() {
  const [settings, setSettings] = useState<HomeSettings>(loadHomeSettings);
  const [dates, setDates] = useState<ExamDates>(loadExamDates);

  const update = (patch: Partial<HomeSettings>) => {
    const next = { ...settings, ...patch };
    setSettings(next);
    saveHomeSettings(next);
  };

  const changeDate = (key: keyof ExamDates, value: string) => {
    if (!value) return;
    const next = { ...dates, [key]: value };
    setDates(next);
    saveExamDates(next);
  };

  const resetDates = () => {
    saveExamDates(null);
    setDates(DEFAULT_EXAM_DATES);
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
        <div className="grid gap-3 sm:grid-cols-3">
          {DATE_FIELDS.map((f) => (
            <label key={f.key} className="text-sm text-slate-800">
              {f.label}
              <input
                type="date"
                value={dates[f.key]}
                onChange={(e) => changeDate(f.key, e.target.value)}
                className="mt-1 block w-full border border-slate-300 rounded px-3 py-2"
              />
            </label>
          ))}
        </div>
        <button type="button" onClick={resetDates} className="text-xs text-[#2463a8] hover:underline">
          試験日を初期の日付(TOEIC 1/31・英検 一次 5/30・二次 7/4)に戻す
        </button>
      </div>
    </section>
  );
}
