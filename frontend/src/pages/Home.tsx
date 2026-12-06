import { useEffect, useState, type ReactNode } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { wakeUpServer } from "../api/client";
import Header from "../shared/components/Header";
import { EXAM_MENUS } from "../shared/exams";
import { DifficultySelect } from "../shared/components/Difficulty";
import { loadSavedLevel, saveLevel, withLevel } from "../shared/level";
import { resetSeen } from "../shared/sessionSeen";
import { IdiomSummaryLine, WordbookSummaryLine } from "./ColorSummary";
import ExamCountdown from "./ExamCountdown";
import QuestionCountBlock from "./QuestionCountBlock";
import { examSummary, totalQuestions } from "../shared/questionCounts";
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

/** ホームのカードの見た目。色は付けず、全部そろえる */
const CARD = "text-left rounded-lg border border-slate-200 bg-white shadow-sm px-4 py-2.5 transition-colors hover:border-slate-400";

/** 題名だけのカード(押すとその機能へ) */
function LinkCard({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button onClick={onClick} className={CARD}>
      <span className="text-lg font-bold text-slate-900">{label}</span>
    </button>
  );
}

/** ホームの大分類。見出しの下にカードを並べる */
function HomeGroup({ title, note, children }: { title: string; note: string; children: ReactNode }) {
  return (
    <section aria-label={title} className="mb-6 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
      <h2 className="text-lg font-bold text-slate-900">{title}</h2>
      <p className="mb-3 text-sm text-slate-600">{note}</p>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">{children}</div>
    </section>
  );
}

/** 題名を押すとその機能のトップへ、下のボタンで練習の種類へ飛べるカード */
function ActionCard({
  label,
  path,
  summary,
  actions,
}: {
  label: string;
  path: string;
  /** 題名の下に出す要約(問題数・色ごとの個数) */
  summary?: ReactNode;
  actions: CardAction[];
}) {
  const navigate = useNavigate();
  return (
    <div
      className={`${CARD} flex flex-col`}
      aria-label={label}
      role="group"
    >
      <button onClick={() => navigate(path)} className="text-left flex-1">
        <span className="block text-lg font-bold text-slate-900">{label}</span>
        {summary}
      </button>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {actions.map((a) => (
          <button
            key={a.path}
            onClick={() => navigate(a.path)}
            className="rounded-full border border-slate-200 bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-800 hover:border-slate-400 transition-colors"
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
            {homeSettings.showTodayMenu && <TodayMenuSection />}

            <HomeGroup title="学習メニュー" note="試験対策・文法・物語・見直し">
              {EXAM_MENUS.map((m) => (
                <button key={m.exam} onClick={() => setSearchParams({ exam: m.exam })} className={CARD}>
                  <h3 className="text-lg font-bold text-slate-900">{m.title}</h3>
                  <ExamCountdown exam={m.exam} />
                  <span className="mt-0.5 block text-xs text-slate-700">{examSummary(m.exam)}</span>
                </button>
              ))}
              <LinkCard label="文法の教科書" onClick={() => navigate("/grammar-book")} />
              <LinkCard label="物語" onClick={() => navigate("/stories")} />
              <LinkCard label="間違えた問題" onClick={() => navigate("/mistakes")} />
            </HomeGroup>

            <HomeGroup
              title="問題数"
              note={`試験の総問題数 ${totalQuestions().toLocaleString("ja-JP")}問(リスニング・リーディング。ライティング・スピーキングは含まない)。単語帳・イディオムは語数と、色ごとの個数`}
            >
              {EXAM_MENUS.map((m) => (
                <QuestionCountBlock key={m.exam} exam={m.exam} title={m.title} />
              ))}
              <ActionCard label="単語帳" path="/wordbook" summary={<WordbookSummaryLine />} actions={WORDBOOK_ACTIONS} />
              <ActionCard label="イディオム" path="/idioms" summary={<IdiomSummaryLine />} actions={IDIOM_ACTIONS} />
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
