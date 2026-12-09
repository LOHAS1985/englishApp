import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  cachedStoryProgress,
  fetchStoryProgress,
  loadStoryIndex,
  type StoryProgress,
  type StorySummary,
} from "../../api/client";
import { messageOf } from "../../shared/errorMessage";
import StoryPage from "./StoryPage";
import { STORY_GENRES, genreOf, storyNumber, storyNumberLabel } from "./storyGenres";
import {
  completedCount,
  hasStarted,
  isFinished,
  latestReading,
  matchesQuery,
  progressOf,
  resumePoint,
  statusOf,
  totalWords,
  type ReadingStatus,
} from "./storyRules";

type StatusFilter = "all" | ReadingStatus;

const STATUS_FILTERS: { id: StatusFilter; label: string }[] = [
  { id: "all", label: "すべて" },
  { id: "unread", label: "未読" },
  { id: "reading", label: "読書中" },
  { id: "done", label: "読了" },
];

/** 物語の一覧。ジャンル・読書の状況・題名や著者で絞り込め、番号順に並べる。続きから読む入口を上に出す */
export default function Stories() {
  const [stories, setStories] = useState<StorySummary[] | null>(null);
  // サーバーの応答を待たずに、最後に取得した読み進みで続きの位置を出す
  const [progress, setProgress] = useState<StoryProgress[]>(cachedStoryProgress);
  const [error, setError] = useState("");
  // ジャンルは URL(?genre=)に持たせ、物語を読んだあとに戻っても同じ分類を開く
  const [searchParams, setSearchParams] = useSearchParams();
  const genre = STORY_GENRES.some((g) => g.id === searchParams.get("genre")) ? (searchParams.get("genre") as string) : "all";
  const [status, setStatus] = useState<StatusFilter>("all");
  const [query, setQuery] = useState("");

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

  const sorted = useMemo(() => [...(stories ?? [])].sort((a, b) => storyNumber(a.id) - storyNumber(b.id)), [stories]);
  const statusOfStory = (s: StorySummary) => statusOf(s, progressOf(progress, s.id));
  const finishedCount = sorted.filter((s) => statusOfStory(s) === "done").length;
  const readingCount = sorted.filter((s) => statusOfStory(s) === "reading").length;
  const continuing = latestReading(sorted, progress);

  const byGenre = (id: string) => sorted.filter((s) => s.genre === id);
  const visible = sorted.filter(
    (s) => (genre === "all" || s.genre === genre) && (status === "all" || statusOfStory(s) === status) && matchesQuery(s, query),
  );
  // 何も絞り込んでいないときだけ、ジャンルごとの見出しで区切る(絞り込み中は、結果をそのまま並べる)
  const grouped = genre === "all" && status === "all" && query.trim() === "";

  const setGenre = (id: string) => setSearchParams(id === "all" ? {} : { genre: id }, { replace: true });
  const statusCount = (id: StatusFilter) => (id === "all" ? sorted.length : sorted.filter((s) => statusOfStory(s) === id).length);

  return (
    <StoryPage wide>
      <div className="mb-5 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h1 className="font-serif text-2xl text-slate-900">物語</h1>
        {stories && (
          <p className="text-sm text-slate-600">
            全 <span className="font-mono font-semibold">{sorted.length}</span> 作品 ・ 読了{" "}
            <span className="font-mono font-semibold">{finishedCount}</span> ・ 読書中{" "}
            <span className="font-mono font-semibold">{readingCount}</span>
          </p>
        )}
      </div>
      {error && <p className="text-sm text-[#c0392b] mb-4">{error}</p>}
      {!stories && !error && <p className="text-sm text-slate-400">読み込み中…</p>}

      {continuing && <ContinueBanner story={continuing} progress={progressOf(progress, continuing.id)} />}

      {stories && (
        <div className="mb-6 space-y-3">
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="題名・著者・番号で探す"
            placeholder="題名・著者・番号で探す"
            className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:outline-2 focus:outline-[#8fae4e]"
          />
          <div role="group" aria-label="ジャンル" className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
            <Chip active={genre === "all"} onClick={() => setGenre("all")}>
              すべて <span className="font-mono">{sorted.length}</span>
            </Chip>
            {STORY_GENRES.map((g) => (
              <Chip key={g.id} active={genre === g.id} onClick={() => setGenre(g.id)} disabled={byGenre(g.id).length === 0}>
                <Dot color={g.color} /> {g.label} <span className="font-mono">{byGenre(g.id).length}</span>
              </Chip>
            ))}
          </div>
          <div role="group" aria-label="読書の状況" className="flex flex-wrap gap-2">
            {STATUS_FILTERS.map((f) => (
              <Chip key={f.id} small active={status === f.id} onClick={() => setStatus(f.id)}>
                {f.label} <span className="font-mono">{statusCount(f.id)}</span>
              </Chip>
            ))}
          </div>
        </div>
      )}

      {stories && visible.length === 0 && (
        <p className="rounded-md border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500">
          条件に合う物語はありません。
        </p>
      )}

      {grouped
        ? STORY_GENRES.filter((g) => byGenre(g.id).length > 0).map((g) => (
            <section key={g.id} aria-label={g.label} className="mb-8">
              <h2 className="mb-3 flex flex-wrap items-baseline gap-x-3 border-b border-slate-200 pb-2 font-serif text-xl text-slate-900">
                <span>
                  <Dot color={g.color} /> {g.label}
                </span>
                <span className="text-xs font-normal text-slate-500">
                  {g.hint} ・ {byGenre(g.id).length}作品
                </span>
              </h2>
              <CardGrid stories={byGenre(g.id)} progress={progress} />
            </section>
          ))
        : visible.length > 0 && (
            <section aria-label="絞り込みの結果">
              <p className="mb-3 text-sm text-slate-600">{visible.length}作品</p>
              <CardGrid stories={visible} progress={progress} />
            </section>
          )}
    </StoryPage>
  );
}

function Dot({ color }: { color: string }) {
  return <span aria-hidden className="mr-0.5 inline-block h-2.5 w-2.5 rounded-full align-baseline" style={{ backgroundColor: color }} />;
}

function Chip({
  active,
  onClick,
  children,
  small = false,
  disabled = false,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
  small?: boolean;
  disabled?: boolean;
}) {
  return (
    <button
      onClick={onClick}
      aria-pressed={active}
      disabled={disabled}
      className={`shrink-0 whitespace-nowrap rounded-full border transition-colors disabled:opacity-40 ${
        small ? "px-3 py-1 text-xs" : "px-3.5 py-1.5 text-sm"
      } ${
        active
          ? "border-[#16233d] bg-[#16233d] font-semibold text-white"
          : "border-slate-300 bg-white text-slate-700 hover:border-[#16233d]"
      }`}
    >
      {children}
    </button>
  );
}

/** 一覧の上の「続きから」。いちばん最近に読んだ読書中の物語へ、しおりの位置から入る */
function ContinueBanner({ story, progress }: { story: StorySummary; progress: StoryProgress | undefined }) {
  const resume = resumePoint(story, progress);
  return (
    <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#8fae4e] bg-[#f2f7ea] px-4 py-3">
      <div className="min-w-0">
        <p className="text-xs text-slate-600">続きから読む</p>
        <p className="truncate font-serif text-base text-slate-900">
          <span className="mr-2 font-mono text-xs text-slate-500">{storyNumberLabel(story.id)}</span>
          {story.title}
        </p>
        <p className="text-xs text-slate-600">
          第{resume.part}話・{resume.paragraph + 1}段落目から
        </p>
      </div>
      <Link
        to={`/stories/${story.id}/${resume.part}`}
        aria-label={`${story.title}を続きから読む`}
        className="shrink-0 rounded bg-[#16233d] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#23365c]"
      >
        続きを読む →
      </Link>
    </div>
  );
}

function CardGrid({ stories, progress }: { stories: StorySummary[]; progress: StoryProgress[] }) {
  return (
    <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {stories.map((story) => (
        <StoryCard key={story.id} story={story} progress={progressOf(progress, story.id)} />
      ))}
    </ul>
  );
}

function StoryCard({ story, progress }: { story: StorySummary; progress: StoryProgress | undefined }) {
  const done = completedCount(story, progress);
  const finished = isFinished(story, progress);
  const resume = resumePoint(story, progress);
  const started = hasStarted(progress);
  const genre = genreOf(story);
  const partWords = (no: number) => story.parts.find((p) => p.no === no)?.words ?? 0;
  const percent = story.parts.length > 0 ? Math.round((done / story.parts.length) * 100) : 0;
  return (
    <li className="flex flex-col rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="font-mono font-semibold text-slate-500">{storyNumberLabel(story.id)}</span>
        {genre && (
          <span className="inline-flex items-center gap-1 text-slate-600">
            <Dot color={genre.color} /> {genre.label}
          </span>
        )}
      </div>
      <h3 className="mt-2 font-semibold text-base leading-snug text-slate-900">{story.title}</h3>
      <p className="text-sm text-slate-700">{story.titleJa}</p>
      <p className="mt-1 text-xs text-slate-500">
        {story.author}
        {story.year ? `(${story.year})` : ""}
      </p>
      <p className="text-xs text-slate-500">
        全{story.parts.length}話 ・ 約{totalWords(story)}語
      </p>
      <div className="mt-2 h-1.5 rounded bg-slate-100" role="presentation">
        <div className="h-1.5 rounded bg-[#8fae4e]" style={{ width: `${percent}%` }} />
      </div>
      <p className="mt-1 text-xs text-slate-500">
        {done} / {story.parts.length} 話を読了
        {started && !finished && (
          <span className="ml-2">
            しおり: 第{resume.part}話・{resume.paragraph + 1}段落目
          </span>
        )}
      </p>
      <div className="mt-auto flex flex-wrap items-center gap-2 pt-3">
        <Link
          to={`/stories/${story.id}/${resume.part}`}
          className="rounded bg-[#16233d] px-3.5 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#23365c]"
        >
          {started && !finished ? `続きから読む(第${resume.part}話)` : finished ? "もう一度読む" : "読み始める"}
        </Link>
        {story.parts.map((p) => (
          <Link
            key={p.no}
            to={`/stories/${story.id}/${p.no}`}
            aria-label={`第${p.no}話を読む(約${partWords(p.no)}語)`}
            className={`rounded border px-2.5 py-2 text-xs transition-colors ${
              progress?.completedParts.includes(p.no)
                ? "border-[#8fae4e] bg-[#f2f7ea] text-slate-800"
                : "border-slate-300 text-slate-700 hover:border-[#8fae4e]"
            }`}
          >
            第{p.no}話{progress?.completedParts.includes(p.no) ? " ✓" : ""}
          </Link>
        ))}
      </div>
    </li>
  );
}
