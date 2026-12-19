import { useEffect, useState, type ReactNode } from "react";
import { Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { wakeUpServer } from "../api/client";
import Header from "../shared/components/Header";
import { EXAM_MENUS } from "../shared/exams";
import { resetSeen } from "../shared/sessionSeen";
import { ColorCountBlock, IdiomSummaryLine, WordbookSummaryLine } from "./ColorSummary";
import ExamCountdown from "./ExamCountdown";
import QuestionCountBlock from "./QuestionCountBlock";
import { totalQuestions } from "../shared/questionCounts";
import TodayMenuSection from "./TodayMenuSection";
import { loadHomeSettings } from "../shared/homeSettings";
import { parseHomeTab, type HomeTab } from "../shared/homeTabs";
import HomeTabs from "./HomeTabs";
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

/** イディオムは単語帳と同じ3つ(4択・穴埋めは一覧から画面で作る) */
const IDIOM_ACTIONS: CardAction[] = [
  { label: "4択", path: "/idioms/choice" },
  { label: "穴埋め", path: "/idioms/fill" },
  { label: "一覧", path: "/idioms/list" },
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
function HomeGroup({
  title,
  note,
  children,
  grid = true,
  hideTitle = false,
}: {
  title: string;
  note?: string;
  children: ReactNode;
  /** true のときは見出しを画面に出さない(タブが同じ名前なので。読み上げには残す) */
  hideTitle?: boolean;
  /** false のときは、子(HomeSection)が自分でカードを並べる */
  grid?: boolean;
}) {
  return (
    <section aria-label={title} className="mb-6 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
      <h2 className={hideTitle ? "sr-only" : "font-bold text-xl text-slate-900"}>{title}</h2>
      {note && <p className="mb-3 text-sm text-slate-600">{note}</p>}
      {grid ? <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">{children}</div> : children}
    </section>
  );
}

/** 学習メニューの中の区分。見出しを付けない区分(title なし)は、どれにも属さないカードを並べる */
function HomeSection({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <section aria-label={title} className="mb-4 last:mb-0">
      {title && (
        <h3 className="mb-1.5 flex items-center gap-2 text-xs font-bold tracking-wider text-slate-600 after:h-px after:flex-1 after:bg-slate-200">
          {title}
        </h3>
      )}
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">{children}</div>
    </section>
  );
}

/** 題名を押すとその機能のトップへ、下のボタンで練習の種類へ飛べるカード */
function ActionCard({
  label,
  path,
  actions,
}: {
  label: string;
  path: string;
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
      </button>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {actions.map((a) => (
          <button
            key={a.path}
            onClick={() => navigate(a.path)}
            className="rounded-full border border-slate-200 bg-slate-100 px-4 py-2 text-sm font-semibold text-slate-800 hover:border-slate-400 transition-colors sm:px-3 sm:py-1 sm:text-xs"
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
  const [searchParams, setSearchParams] = useSearchParams();
  // 以前の「/?exam=toeic」は、試験のメニューの画面(/toeic)へ移す(古いブックマーク用)
  const legacyExam = EXAM_MENUS.find((m) => m.exam === searchParams.get("exam"));
  // 学習メニュー・問題数・今週の学習は、タブで切り替える(履歴を増やさない)
  const tab = parseHomeTab(searchParams.get("tab"));
  const changeTab = (next: HomeTab) => setSearchParams(next === "menu" ? {} : { tab: next }, { replace: true });

  // 復習は「今日のメニュー」に入るので、ホームには別に出さない
  const [homeSettings] = useState(loadHomeSettings);

  useEffect(() => {
    wakeUpServer();
    // ホームに戻ったら、問題画面で出した問題を忘れる(次に開いたときは、また全部から出す)
    resetSeen();
  }, []);

  if (legacyExam) return <Navigate to={`/${legacyExam.exam}`} replace />;

  return (
    <div className="min-h-screen bg-[#f0f2f5] text-slate-900">
      <Header />

      <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-8 sm:py-12">
        {homeSettings.showTodayMenu && <TodayMenuSection />}

        <HomeTabs tab={tab} onChange={changeTab} />
        <div role="tabpanel" id="home-tabpanel" aria-labelledby={`home-tab-${tab}`}>
          {tab === "menu" && (
            <HomeGroup title="学習メニュー" hideTitle grid={false}>
              <HomeSection title="試験対策">
                {EXAM_MENUS.map((m) => (
                  <button key={m.exam} onClick={() => navigate(`/${m.exam}`)} className={CARD}>
                    <span className="block text-lg font-bold text-slate-900">{m.title}</span>
                    <ExamCountdown exam={m.exam} />
                  </button>
                ))}
              </HomeSection>
              <HomeSection title="語彙・文法">
                <ActionCard label="単語帳" path="/wordbook" actions={WORDBOOK_ACTIONS} />
                <ActionCard label="イディオム" path="/idioms" actions={IDIOM_ACTIONS} />
                <LinkCard label="文法の教科書" onClick={() => navigate("/grammar-book")} />
                <LinkCard label="言い換えドリル" onClick={() => navigate("/paraphrase")} />
              </HomeSection>
              <HomeSection title="耳の練習">
                <LinkCard label="音の聞き分け" onClick={() => navigate("/minimal-pairs")} />
                <LinkCard label="ディクテーション" onClick={() => navigate("/dictation")} />
                <LinkCard label="シャドーイング" onClick={() => navigate("/shadowing")} />
              </HomeSection>
              <HomeSection>
                <LinkCard label="間違えた問題" onClick={() => navigate("/mistakes")} />
                <LinkCard label="物語" onClick={() => navigate("/stories")} />
              </HomeSection>
            </HomeGroup>
          )}
          {tab === "count" && (
            <HomeGroup title="問題数" note={`総問題数 ${totalQuestions().toLocaleString("ja-JP")}問`}>
              {EXAM_MENUS.map((m) => (
                <QuestionCountBlock key={m.exam} exam={m.exam} title={m.title} />
              ))}
              <ColorCountBlock title="単語帳">
                <WordbookSummaryLine />
              </ColorCountBlock>
              <ColorCountBlock title="イディオム">
                <IdiomSummaryLine />
              </ColorCountBlock>
            </HomeGroup>
          )}
          {tab === "week" && <WeeklyStatsSection />}
        </div>
      </div>
    </div>
  );
}
