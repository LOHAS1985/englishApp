import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { wakeUpServer } from "../api/client";
import { DifficultySelect } from "../shared/components/Difficulty";
import FeatureShell from "../shared/components/FeatureShell";
import { EXAM_MENUS, type Exam } from "../shared/exams";
import { loadSavedLevel, saveLevel, withLevel } from "../shared/level";
import { resetSeen } from "../shared/sessionSeen";
import ExamCountdown from "./ExamCountdown";

/**
 * 試験(TOEIC・英検)のメニュー。ホームの「学習メニュー」から開き、技能ごとのパート(形式)へ進む。
 * 他の機能のトップ画面と同じ枠(FeatureShell)で、戻るとホームに戻る。難易度は問題を解く前にここで一度だけ選ぶ(?level= で渡す)
 */
export default function ExamMenuPage({ exam }: { exam: Exam }) {
  const navigate = useNavigate();
  const menu = EXAM_MENUS.find((m) => m.exam === exam)!;
  const [level, setLevel] = useState<number | undefined>(loadSavedLevel);
  const changeLevel = (l: number | undefined) => {
    setLevel(l);
    saveLevel(l);
  };

  useEffect(() => {
    wakeUpServer();
    // 試験のメニューを開いたら、問題画面で出した問題を忘れる(次に開いたときは、また全部から出す)
    resetSeen();
  }, []);

  return (
    <FeatureShell title={menu.title} summary={<ExamCountdown exam={exam} />}>
      <div className="mb-6 rounded-lg bg-white border border-slate-200 p-4">
        <DifficultySelect value={level} onChange={changeLevel} />
      </div>

      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        {menu.sections.map((section) => (
          <div key={section.skill} className="rounded-lg bg-white border border-slate-200 shadow-sm p-5">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-lg font-bold text-slate-900">{section.skill}</h2>
              <span className="text-2xl">{section.icon}</span>
            </div>
            {section.items.map((it) => (
              <button
                key={it.path}
                onClick={() => navigate(withLevel(it.path, level))}
                className="w-full text-left py-2.5 px-2 rounded-md hover:bg-slate-100 transition-colors flex items-center justify-between gap-3"
              >
                <span className="text-slate-900">{it.label}</span>
                <span className="text-slate-500">→</span>
              </button>
            ))}
          </div>
        ))}
      </div>
    </FeatureShell>
  );
}
