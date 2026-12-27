import PracticeSetPage from "../../shared/components/PracticeSetPage";
import { READING_SECONDS_PER_QUESTION } from "../../shared/timedPractice";
import WordCapture from "../wordbook/WordCapture";
import SentenceAnalysis from "./SentenceAnalysis";

const TYPES = ["toeic-part6", "toeic-part7", "eiken-cloze", "eiken-long"];

export default function ReadingPractice() {
  return (
    <PracticeSetPage
      feature="reading"
      types={TYPES}
      showTitle
      splitOnWide
      timedSecondsPerQuestion={READING_SECONDS_PER_QUESTION}
      renderMaterial={(set, result) => (
        <>
          <WordCapture>
            <div className="font-serif text-[0.9375rem] leading-7 text-slate-800 whitespace-pre-wrap border border-slate-200 rounded-md p-4 bg-slate-50">
              {set.passage}
            </div>
          </WordCapture>
          {/* 和訳は解答後に、英文の下に並べて読み比べられるようにする */}
          {result?.translation && (
            <div className="mt-3 text-sm leading-7 text-slate-600 whitespace-pre-wrap border border-slate-200 rounded-md p-4">
              <p className="text-xs font-semibold text-slate-500 mb-2">和訳</p>
              {result.translation}
            </div>
          )}
          {/* 解説の中の語も選んで辞書を引けるようにする */}
          {result && (
            <WordCapture>
              <SentenceAnalysis passageId={set.id} />
            </WordCapture>
          )}
        </>
      )}
    />
  );
}
