import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  cachedStoryProgress,
  fetchStoryProgress,
  loadStoryIndex,
  type StoryProgress,
  type StorySummary,
} from "../../api/client";
import { messageOf } from "../../shared/errorMessage";
import StoryPage from "./StoryPage";
import { completedCount, hasStarted, isFinished, progressOf, resumePoint, totalWords } from "./storyRules";

/** 物語の一覧。読み終えた話の数としおり、続きから読むボタンを出す */
export default function Stories() {
  const [stories, setStories] = useState<StorySummary[] | null>(null);
  // サーバーの応答を待たずに、最後に取得した読み進みで続きの位置を出す
  const [progress, setProgress] = useState<StoryProgress[]>(cachedStoryProgress);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    loadStoryIndex()
      .then((list) => !cancelled && setStories(list))
      .catch((e) => !cancelled && setError(messageOf(e, "物語の一覧を読み込めませんでした")));
    // 取得に失敗しても、保存済みの読み進みで一覧は出せる
    fetchStoryProgress()
      .then((list) => !cancelled && setProgress(list))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <StoryPage>
      <h1 className="font-serif text-2xl text-slate-900 mb-6">物語</h1>
      {error && <p className="text-sm text-[#c0392b] mb-4">{error}</p>}
      {!stories && !error && <p className="text-sm text-slate-400">読み込み中…</p>}
      <ul className="space-y-4">
        {stories?.map((story) => (
          <StoryCard key={story.id} story={story} progress={progressOf(progress, story.id)} />
        ))}
      </ul>
    </StoryPage>
  );
}

function StoryCard({ story, progress }: { story: StorySummary; progress: StoryProgress | undefined }) {
  const done = completedCount(story, progress);
  const finished = isFinished(story, progress);
  const resume = resumePoint(story, progress);
  const started = hasStarted(progress);
  const partWords = (no: number) => story.parts.find((p) => p.no === no)?.words ?? 0;
  return (
    <li className="border border-slate-200 rounded-md p-4">
      <h2 className="font-serif text-lg text-slate-900">{story.title}</h2>
      <p className="text-sm text-slate-700">{story.titleJa}</p>
      <p className="text-xs text-slate-500 mt-1">
        {story.author}
        {story.year ? `(${story.year})` : ""} ・ 全{story.parts.length}話 ・ 約{totalWords(story)}語
      </p>
      <p className="text-xs text-slate-500 mt-1">
        {done} / {story.parts.length} 話を読了
        {started && !finished && (
          <span className="ml-2">
            しおり: 第{resume.part}話・{resume.paragraph + 1}段落目
          </span>
        )}
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Link
          to={`/stories/${story.id}/${resume.part}`}
          className="text-sm font-semibold text-white bg-[#16233d] rounded px-4 py-2 hover:bg-[#23365c] transition-colors"
        >
          {started && !finished ? `続きから読む(第${resume.part}話)` : finished ? "もう一度読む" : "読み始める"}
        </Link>
        {story.parts.map((p) => (
          <Link
            key={p.no}
            to={`/stories/${story.id}/${p.no}`}
            aria-label={`第${p.no}話を読む(約${partWords(p.no)}語)`}
            className={`text-sm border rounded px-3 py-2 transition-colors ${
              progress?.completedParts.includes(p.no)
                ? "border-[#8fae4e] bg-[#f2f7ea] text-slate-800"
                : "border-slate-300 hover:border-[#8fae4e] text-slate-700"
            }`}
          >
            第{p.no}話{progress?.completedParts.includes(p.no) ? " ✓" : ""}
          </Link>
        ))}
      </div>
    </li>
  );
}
