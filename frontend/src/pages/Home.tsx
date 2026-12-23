import { useEffect, useId, useState, type ReactNode } from "react";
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
import { isSectionClosed, saveSectionClosed } from "../shared/homeSections";
import { parseHomeTab, type HomeTab } from "../shared/homeTabs";
import HomeTabs from "./HomeTabs";
import WeeklyStatsSection from "./WeeklyStatsSection";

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

/** 学習メニューの中の区分。見出しを押すと開閉し、開閉は端末に覚えさせる(閉じたままでも、次に開いたとき同じ) */
function HomeSection({ title, children }: { title: string; children: ReactNode }) {
  const [closed, setClosed] = useState(() => isSectionClosed(title));
  const bodyId = useId();
  const toggle = () => {
    saveSectionClosed(title, !closed);
    setClosed(!closed);
  };
  return (
    <section aria-label={title} className="mb-4 last:mb-0">
      <h3 className="mb-1.5">
        <button
          type="button"
          onClick={toggle}
          aria-expanded={!closed}
          aria-controls={closed ? undefined : bodyId}
          className="flex w-full items-center gap-2 py-1 text-xs font-bold tracking-wider text-slate-600 after:h-px after:flex-1 after:bg-slate-200 hover:text-slate-900"
        >
          <span aria-hidden="true" className="w-3 text-[10px]">
            {closed ? "▶" : "▼"}
          </span>
          {title}
        </button>
      </h3>
      {!closed && (
        <div id={bodyId} className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {children}
        </div>
      )}
    </section>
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
                <LinkCard label="単語帳" onClick={() => navigate("/wordbook")} />
                <LinkCard label="イディオム" onClick={() => navigate("/idioms")} />
                <LinkCard label="文法の教科書" onClick={() => navigate("/grammar-book")} />
              </HomeSection>
              <HomeSection title="復習・トレーニング">
                <LinkCard label="間違えた問題" onClick={() => navigate("/mistakes")} />
                <LinkCard label="トレーニング" onClick={() => navigate("/training")} />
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
