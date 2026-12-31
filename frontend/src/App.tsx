import { lazy, Suspense, useEffect } from "react";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { flushOutbox } from "./api/client";
import Home from "./pages/Home";
import ExamMenuPage from "./pages/ExamMenuPage";
import Training from "./pages/Training";
import Grammar from "./features/grammar/Grammar";
import Listening from "./features/listening/Listening";
import Vocab from "./features/vocab/Vocab";
import ReadingPractice from "./features/reading/ReadingPractice";
import DictionaryDock from "./features/dictionary/DictionaryDock";
import KeyHelpDock from "./features/keyhelp/KeyHelpDock";
import DeviceGate from "./features/device/DeviceGate";
import StatusNotice from "./shared/components/StatusNotice";

// 使う頻度の低い画面は、開いたときに読み込む(最初に読み込む量を減らす)
const Writing = lazy(() => import("./features/writing/Writing"));
const Speaking = lazy(() => import("./features/speaking/Speaking"));
const InterviewMock = lazy(() => import("./features/speaking/InterviewMock"));
const Admin = lazy(() => import("./pages/Admin"));
const MyPage = lazy(() => import("./pages/MyPage"));
const Mock = lazy(() => import("./features/mock/Mock"));
const Wordbook = lazy(() => import("./features/wordbook/Wordbook"));
const WordbookQuiz = lazy(() => import("./features/wordbook/WordbookQuiz"));
const WordbookList = lazy(() => import("./features/wordbook/WordbookList"));
const GrammarBook = lazy(() => import("./features/grammarBook/GrammarBook"));
const GrammarBookChapter = lazy(() => import("./features/grammarBook/GrammarBookChapter"));
const GrammarBookSaved = lazy(() => import("./features/grammarBook/GrammarBookSaved"));
const Idioms = lazy(() => import("./features/idioms/Idioms"));
const IdiomList = lazy(() => import("./features/idioms/IdiomList"));
const IdiomChoice = lazy(() => import("./features/idioms/IdiomChoice"));
const MinimalPairs = lazy(() => import("./features/minimalPairs/MinimalPairs"));
const Dictation = lazy(() => import("./features/dictation/Dictation"));
const Shadowing = lazy(() => import("./features/shadowing/Shadowing"));
const Paraphrase = lazy(() => import("./features/paraphrase/Paraphrase"));
const IdiomFill = lazy(() => import("./features/idioms/IdiomFill"));
const Stories = lazy(() => import("./features/stories/Stories"));
const StoryReader = lazy(() => import("./features/stories/StoryReader"));
const Mistakes = lazy(() => import("./features/mistakes/Mistakes"));
const Dictionary = lazy(() => import("./features/dictionary/Dictionary"));

export default function App() {
  // 前回送れなかった解答記録を送る。オンラインに戻ったとき・画面に戻ってきたときにも再送する
  useEffect(() => {
    const flush = () => void flushOutbox();
    const onVisible = () => document.visibilityState === "visible" && flush();
    flush();
    window.addEventListener("online", flush);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.removeEventListener("online", flush);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  return (
    <BrowserRouter basename="/englishApp">
      <DeviceGate />
      <StatusNotice />
      <Suspense fallback={<p className="p-6 text-sm text-slate-400">読み込み中…</p>}>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/toeic" element={<ExamMenuPage exam="toeic" />} />
        <Route path="/eiken" element={<ExamMenuPage exam="eiken" />} />
        <Route path="/writing" element={<Writing />} />
        <Route path="/grammar" element={<Grammar />} />
        <Route path="/reading/practice" element={<ReadingPractice />} />
        <Route path="/vocab" element={<Vocab />} />
        <Route path="/listening" element={<Listening />} />
        <Route path="/speaking" element={<Speaking />} />
        <Route path="/speaking/mock" element={<InterviewMock />} />
        <Route path="/mock" element={<Mock />} />
        <Route path="/mock/eiken" element={<Mock kind="eiken" />} />
        <Route path="/wordbook" element={<Wordbook />} />
        <Route path="/wordbook/quiz" element={<WordbookQuiz />} />
        <Route path="/wordbook/list" element={<WordbookList />} />
        <Route path="/grammar-book" element={<GrammarBook />} />
        <Route path="/grammar-book/saved" element={<GrammarBookSaved />} />
        <Route path="/grammar-book/:chapterId" element={<GrammarBookChapter />} />
        <Route path="/idioms" element={<Idioms />} />
        <Route path="/idioms/list" element={<IdiomList />} />
        <Route path="/idioms/choice" element={<IdiomChoice />} />
        <Route path="/minimal-pairs" element={<MinimalPairs />} />
        <Route path="/dictation" element={<Dictation />} />
        <Route path="/shadowing" element={<Shadowing />} />
        <Route path="/paraphrase" element={<Paraphrase />} />
        <Route path="/idioms/fill" element={<IdiomFill />} />
        <Route path="/stories" element={<Stories />} />
        <Route path="/stories/:id/:part" element={<StoryReader />} />
        <Route path="/training" element={<Training />} />
        <Route path="/mistakes" element={<Mistakes />} />
        <Route path="/dictionary" element={<Dictionary />} />
        <Route path="/admin" element={<Admin />} />
        <Route path="/mypage" element={<MyPage />} />
        {/* catch-all: redirect unknown paths to home (handles invalid public base URLs) */}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      </Suspense>
      <DictionaryDock />
      <KeyHelpDock />
    </BrowserRouter>
  );
}
