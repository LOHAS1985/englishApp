import { useEffect, useState, type ReactNode } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { wakeUpServer } from "../api/client";
import Header from "../shared/components/Header";
import { EXAM_MENUS } from "../shared/exams";
import { DifficultySelect } from "../shared/components/Difficulty";
import { loadSavedLevel, saveLevel, withLevel } from "../shared/level";
import { resetSeen } from "../shared/sessionSeen";
import ExamPlanSection from "./ExamPlanSection";
import TodayMenuSection from "./TodayMenuSection";
import { loadHomeSettings } from "../shared/homeSettings";
import WeeklyStatsSection from "./WeeklyStatsSection";

interface CardAction {
  label: string;
  path: string;
}

/** 単語帳・イディオムのカードの入口。試験のカードと並べ、よく使う練習へすぐ飛べるようにする */
const WORDBOOK_ACTIONS: CardAction[] = [
  { label: "4択", path: "/wordbook/quiz?type=choice" },
  { label: "穴埋め", path: "/wordbook/quiz?type=fill" },
  { label: "一覧", path: "/wordbook/list" },
];

/** イディオムは単語帳と同じ3つ。4択は語彙問題のイディオム(point「イディオム(…)」)から出す */
const IDIOM_ACTIONS: CardAction[] = [
  { label: "4択", path: "/idioms/choice" },
  { label: "穴埋め", path: "/idioms/fill" },
  { label: "一覧", path: "/idioms" },
];

/** ホームの大分類。見出しの下にカードを並べる */
function HomeGroup({ title, note, children }: { title: string; note: string; children: ReactNode }) {
  return (
    <section aria-label={title} className="mb-6 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
      <h2 className="text-lg font-bold text-slate-900">{title}</h2>
      <p className="mb-3 text-sm text-slate-600">{note}</p>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">{children}</div>
    </section>
  );
}

/** 題名を押すとその機能のトップへ、下のボタンで練習の種類へ飛べるカード */
function ActionCard({
  label,
  icon,
  color,
  path,
  note,
  actions,
}: {
  label: string;
  icon: string;
  color: string;
  path: string;
  note?: string;
  actions: CardAction[];
}) {
  const navigate = useNavigate();
  return (
    <div
      className={`rounded-lg shadow-md p-4 transform transition hover:scale-[1.02] flex flex-col ${color}`}
      aria-label={label}
      role="group"
    >
      <button onClick={() => navigate(path)} className="text-left flex-1">
        <span className="flex items-center justify-between gap-2">
          <span className="text-lg font-bold text-slate-900">{label}</span>
          <span className="text-lg" aria-hidden>
            {icon}
          </span>
        </span>
        {note && <span className="mt-1 block text-xs text-slate-800">{note}</span>}
      </button>
      <div className="mt-3 flex flex-wrap gap-1.5">
        {actions.map((a) => (
          <button
            key={a.path}
            onClick={() => navigate(a.path)}
            className="rounded-full bg-white px-3 py-1 text-xs font-semibold text-slate-800 shadow-sm hover:bg-slate-100 transition-colors"
          >
            {a.label}
          </button>
        ))}
      </div>
    </div>
  );
}

export default function Home() {
  const navigate = useNavigate();
  // 選んだ試験は URL(?exam=)に持たせ、問題画面から戻ったときもメニューを開いたままにする
  const [searchParams, setSearchParams] = useSearchParams();
  const menu = EXAM_MENUS.find((m) => m.exam === searchParams.get("exam"));

  // 難易度は問題を解く前にここで一度だけ選ぶ(問題画面には ?level= で渡す)
  const [level, setLevel] = useState<number | undefined>(loadSavedLevel);
  const changeLevel = (l: number | undefined) => {
    setLevel(l);
    saveLevel(l);
  };

  // 復習は「今日のメニュー」に入るので、ホームには別に出さない
  const [homeSettings] = useState(loadHomeSettings);

  useEffect(() => {
    wakeUpServer();
    // ホームに戻ったら、問題画面で出した問題を忘れる(次に開いたときは、また全部から出す)
    resetSeen();
  }, []);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <Header />

      <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-8 sm:py-12">
        {!menu ? (
          <>
            <ExamPlanSection />
            {homeSettings.showTodayMenu && <TodayMenuSection />}

            <HomeGroup title="試験対策" note="TOEIC・英検準1級のパート別の練習と模試">
              {EXAM_MENUS.map((m) => (
                <button
                  key={m.exam}
                  onClick={() => setSearchParams({ exam: m.exam })}
                  className={`text-left rounded-lg shadow-md p-4 transform transition hover:scale-[1.02] ${m.color}`}
                >
                  <h3 className="text-lg font-bold text-slate-900">{m.title}</h3>
                </button>
              ))}
            </HomeGroup>

            <HomeGroup title="単語帳・イディオム" note="語彙を4択・穴埋め・一覧で身につける">
              <ActionCard
                label="単語帳"
                icon="📚"
                color="bg-gradient-to-br from-[#84fab0] to-[#8fd3f4]"
                path="/wordbook"
                actions={WORDBOOK_ACTIONS}
              />
              <ActionCard
                label="イディオム"
                icon="💬"
                color="bg-gradient-to-br from-[#f6d365] to-[#fda085]"
                path="/idioms"
                note="句動詞・慣用句・ビジネス語句"
                actions={IDIOM_ACTIONS}
              />
            </HomeGroup>

            <HomeGroup title="文法・読み物" note="教科書と物語で土台を固める">
              <button
                onClick={() => navigate("/grammar-book")}
                className="text-left rounded-lg shadow-md p-4 transform transition hover:scale-[1.02] bg-gradient-to-br from-[#fbc2eb] to-[#a6c1ee]"
              >
                <span className="flex items-center justify-between gap-2">
                  <span className="text-lg font-bold text-slate-900">文法の教科書</span>
                  <span className="text-lg" aria-hidden>
                    📖
                  </span>
                </span>
                <span className="mt-1 block text-xs text-slate-800">例文つきで、基礎から試験対策まで</span>
              </button>

              <button
                onClick={() => navigate("/stories")}
                className="text-left rounded-lg shadow-md p-4 transform transition hover:scale-[1.02] bg-gradient-to-br from-[#e0c3fc] to-[#8ec5fc]"
              >
                <span className="flex items-center justify-between gap-2">
                  <span className="text-lg font-bold text-slate-900">物語</span>
                  <span className="text-lg" aria-hidden>
                    📕
                  </span>
                </span>
              </button>
            </HomeGroup>

            <HomeGroup title="見直し" note="間違えた問題を、答えと解説で見直す">
              <button
                onClick={() => navigate("/mistakes")}
                className="text-left rounded-lg shadow-md p-4 transform transition hover:scale-[1.02] bg-gradient-to-br from-[#ff9a9e] to-[#fecfef]"
              >
                <span className="flex items-center justify-between gap-2">
                  <span className="text-lg font-bold text-slate-900">間違えた問題</span>
                  <span className="text-lg" aria-hidden>
                    📝
                  </span>
                </span>
                <span className="mt-1 block text-xs text-slate-800">文法・語彙・読解・リスニング</span>
              </button>
            </HomeGroup>

            <WeeklyStatsSection />
          </>
        ) : (
          <>
            <button
              onClick={() => setSearchParams({})}
              className="text-sm text-[#2463a8] hover:underline mb-4"
            >
              ← 試験の選択に戻る
            </button>
            <div className={`rounded-lg shadow-lg p-6 mb-6 ${menu.color}`}>
              <h2 className="text-2xl font-bold text-slate-900">{menu.title}</h2>
            </div>

            <div className="mb-6 rounded-lg bg-white border border-slate-200 p-4">
              <DifficultySelect value={level} onChange={changeLevel} />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {menu.sections.map((section) => (
                <div key={section.skill} className="rounded-lg bg-white border border-slate-200 shadow-sm p-5">
                  <div className="flex items-center justify-between mb-3">
                    <h3 className="text-lg font-bold text-slate-900">{section.skill}</h3>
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
          </>
        )}
      </div>
    </div>
  );
}
