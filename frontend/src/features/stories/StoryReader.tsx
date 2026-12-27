import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import SessionSummary from "../../shared/components/SessionSummary";
import EndButton from "../../shared/components/EndButton";
import { useQuizSession } from "../../shared/useQuizSession";
import {
  cachedStoryProgress,
  completeStoryPart,
  fetchStoryProgress,
  loadStory,
  saveStoryBookmark,
  saveStoryProgressCache,
  type Story,
  type StoryPart,
  type StoryProgress,
} from "../../api/client";
import { messageOf } from "../../shared/errorMessage";
import { LETTERS } from "../../shared/shuffle";
import PronounceButton from "../wordbook/PronounceButton";
import WordCapture from "../wordbook/WordCapture";
import StoryPage from "./StoryPage";
import { progressOf, withBookmark, withCompletion } from "./storyRules";

/** 物語の1話。本文(段落ごとの日本語訳としおり)と、話の終わりの理解確認 */
export default function StoryReader() {
  const { id = "", part = "1" } = useParams();
  // 話を移ったときに、解答・開いた訳・時間の計測をまとめて作り直す
  return <PartView key={`${id}-${part}`} storyId={id} partNo={Number(part)} />;
}

interface GradedResult {
  score: number;
  total: number;
  /** 設問ごとに: 選んだ記号・正解の記号 */
  picks: { selected: string; answer: string }[];
}

function PartView({ storyId, partNo }: { storyId: string; partNo: number }) {
  const [story, setStory] = useState<Story | null>(null);
  const [error, setError] = useState("");
  const [progress, setProgress] = useState<StoryProgress[]>(cachedStoryProgress);
  const [shownJa, setShownJa] = useState<Record<number, boolean>>({});
  const [answers, setAnswers] = useState<string[]>([]);
  const navigate = useNavigate();
  const session = useQuizSession("/stories");
  const [graded, setGraded] = useState<GradedResult | null>(null);
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved" | "failed">("idle");
  const [saveError, setSaveError] = useState("");

  const startedAt = useRef(0);
  const requestId = useRef("");
  const scrolled = useRef(false);
  /** 利用者がこの画面でしおりを動かしたか(サーバーの値で、動かした位置を上書きしないため) */
  const movedBookmark = useRef(false);
  const progressRef = useRef(progress);
  // 操作の中で最新の読み進みを使うため、描画のたびに ref へ写す(描画の最中には書かない)
  useEffect(() => {
    progressRef.current = progress;
  }, [progress]);

  useEffect(() => {
    startedAt.current = Date.now();
    requestId.current = globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    let cancelled = false;
    loadStory(storyId)
      .then((s) => !cancelled && setStory(s))
      .catch((e) => !cancelled && setError(messageOf(e, "物語を読み込めませんでした")));
    // 別の端末で付けたしおりを取る。取れなくても、保存済みの値で読める
    fetchStoryProgress()
      .then((list) => {
        if (cancelled) return;
        // この画面でしおりを動かした後は、その位置を残す(動かす前のサーバーの値で戻さない)
        if (!movedBookmark.current) setProgress(list);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [storyId]);

  const current: StoryPart | undefined = story?.parts.find((p) => p.no === partNo);
  const mine = progressOf(progress, storyId);
  const bookmarkHere = mine && mine.bookmarkPart === partNo ? mine.bookmarkParagraph : null;

  // しおりのある段落へ移る(最初に表示したとき1回。別の端末のしおりが後から届いたときも1回だけ追う)
  useEffect(() => {
    if (!current || bookmarkHere === null || bookmarkHere === 0 || scrolled.current || movedBookmark.current) return;
    scrolled.current = true;
    document.getElementById(`para-${bookmarkHere}`)?.scrollIntoView({ block: "start" });
  }, [current, bookmarkHere]);

  if (error) {
    return (
      <StoryPage back={{ to: "/stories", label: "物語の一覧" }}>
        <p className="text-sm text-[#c0392b]">{error}</p>
      </StoryPage>
    );
  }
  if (!story) {
    return (
      <StoryPage back={{ to: "/stories", label: "物語の一覧" }}>
        <p className="text-sm text-slate-400">読み込み中…</p>
      </StoryPage>
    );
  }
  if (!current) {
    return (
      <StoryPage back={{ to: "/stories", label: "物語の一覧" }}>
        <p className="text-sm text-[#c0392b]">この話は見つかりません。</p>
      </StoryPage>
    );
  }

  const allJa = current.paragraphs.every((_, i) => shownJa[i]);
  const nextPart = story.parts.find((p) => p.no === partNo + 1)?.no ?? null;
  /** 答えていない設問の数。分からない設問があっても解答できる(未回答は不正解として数える) */
  const unanswered = current.questions.filter((_, i) => !answers[i]).length;

  const setBookmark = (paragraph: number) => {
    movedBookmark.current = true;
    const next = withBookmark(progressRef.current, storyId, partNo, paragraph, new Date().toISOString());
    setProgress(next);
    saveStoryProgressCache(next);
    // 保存に失敗しても読み進められる(画面と保存済みの値には残っている)
    saveStoryBookmark(storyId, partNo, paragraph).catch(() => {});
  };

  const send = async (picks: string[]) => {
    setSaveState("saving");
    setSaveError("");
    try {
      const seconds = Math.round((Date.now() - startedAt.current) / 1000);
      await completeStoryPart(storyId, partNo, picks, seconds, requestId.current);
      setSaveState("saved");
    } catch (e) {
      setSaveError(messageOf(e, "記録を保存できませんでした"));
      setSaveState("failed");
    }
  };

  const submit = () => {
    const picks = current.questions.map((_, i) => answers[i] ?? "");
    const results = current.questions.map((q, i) => ({ selected: picks[i], answer: q.answer }));
    const score = results.filter((r) => r.selected === r.answer).length;
    setGraded({ score, total: results.length, picks: results });
    session.record(score === results.length, Math.round((Date.now() - startedAt.current) / 1000));
    const next = withCompletion(progressRef.current, storyId, partNo, nextPart, new Date().toISOString());
    setProgress(next);
    saveStoryProgressCache(next);
    void send(picks);
  };

  if (session.finished) {
    return (
      <StoryPage back={{ to: "/stories", label: "物語の一覧" }}>
        <SessionSummary
          tally={session.tally}
          xp={session.gain}
          outputUnit="話"
          onContinue={session.resume}
          onHome={() => navigate("/")}
        />
      </StoryPage>
    );
  }

  return (
    <StoryPage back={{ to: "/stories", label: "物語の一覧" }}>
      <h1 className="font-serif text-2xl text-slate-900">{story.title}</h1>
      <p className="text-sm text-slate-700 mb-1">{story.titleJa}</p>
      <p className="text-xs text-slate-500 mb-4">
        第{partNo}話 / 全{story.parts.length}話
      </p>

      <div className="mb-4 flex flex-wrap gap-2">
        <button
          onClick={() => setShownJa(allJa ? {} : Object.fromEntries(current.paragraphs.map((_, i) => [i, true])))}
          aria-pressed={allJa}
          className="text-sm border border-slate-300 rounded px-3 py-1.5 hover:border-[#8fae4e] transition-colors"
        >
          {allJa ? "すべての訳を隠す" : "すべての訳を表示"}
        </button>
      </div>

      <WordCapture>
        <div className="space-y-6">
          {current.paragraphs.map((p, i) => {
            const marked = bookmarkHere === i;
            return (
              <div
                key={i}
                id={`para-${i}`}
                className={`relative pl-10 pr-2 py-2 rounded ${marked ? "bg-[#f2f7ea]" : ""}`}
              >
                <button
                  onClick={() => setBookmark(i)}
                  aria-label={`${i + 1}段落目にしおりを付ける`}
                  aria-pressed={marked}
                  title="しおりを付ける"
                  className="absolute left-1 top-2 text-xl leading-none"
                >
                  <span aria-hidden className={marked ? "" : "grayscale"}>
                    🔖
                  </span>
                </button>
                <p className="font-serif text-[0.9375rem] leading-7 text-slate-800">{p.en}</p>
                <div className="mt-2 flex items-center gap-2">
                  <PronounceButton word={p.en} label="段落を再生" />
                  <button
                    onClick={() => setShownJa((prev) => ({ ...prev, [i]: !prev[i] }))}
                    aria-pressed={!!shownJa[i]}
                    className="text-xs border border-slate-300 rounded px-2 py-1 hover:border-[#8fae4e] transition-colors"
                  >
                    {shownJa[i] ? "訳を隠す" : "訳"}
                  </button>
                </div>
                {shownJa[i] && <p className="mt-2 text-sm leading-7 text-slate-600">{p.ja}</p>}
              </div>
            );
          })}
        </div>
      </WordCapture>

      <section aria-label="理解確認" className="mt-10">
        <h2 className="font-bold text-lg text-slate-900 mb-4 border-b border-slate-200 pb-2">理解確認</h2>
        <div className="space-y-5">
          {current.questions.map((q, qi) => (
            <div key={qi} className="border border-slate-200 rounded-md p-4">
              <p className="text-sm font-semibold text-slate-900 mb-3">
                {qi + 1}. {q.question}
              </p>
              <div className="space-y-2">
                {q.choices.map((text, ci) => {
                  const letter = LETTERS[ci];
                  const selected = answers[qi] === letter;
                  const isAnswer = graded !== null && q.answer === letter;
                  const wrongPick = graded !== null && selected && !isAnswer;
                  return (
                    <button
                      key={letter}
                      onClick={() => !graded && setAnswers((prev) => Object.assign([...prev], { [qi]: letter }))}
                      disabled={graded !== null}
                      aria-pressed={selected}
                      className={`w-full text-left border rounded px-3 py-2.5 text-sm transition-colors ${
                        isAnswer
                          ? "border-[#8fae4e] bg-[#f2f7ea]"
                          : wrongPick
                            ? "border-[#c0392b] bg-[#fbeceb]"
                            : selected
                              ? "border-[#8fae4e] bg-[#f2f7ea]"
                              : "border-slate-200 hover:border-[#8fae4e]"
                      }`}
                    >
                      <span className="font-mono font-semibold mr-2">({letter})</span>
                      {text}
                      {isAnswer && <span className="ml-2 text-xs font-semibold text-[#6a8a3e]">✓ 正解</span>}
                      {wrongPick && <span className="ml-2 text-xs font-semibold text-[#c0392b]">✕ あなたの選択</span>}
                    </button>
                  );
                })}
              </div>
              {graded && <p className="mt-3 text-sm leading-relaxed text-slate-700">{q.explanation}</p>}
            </div>
          ))}
        </div>

        {!graded ? (
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <button
              onClick={submit}
              className="text-sm font-semibold text-white bg-[#8fae4e] rounded px-5 py-3 hover:bg-[#7a9843] transition-colors"
            >
              解答する
            </button>
            {unanswered > 0 && <span className="text-xs text-slate-500">未回答の {unanswered} 問は、不正解として数えます</span>}
          </div>
        ) : (
          <div className="mt-6">
            <p className="text-sm text-slate-900">
              正解 <span className="font-mono font-semibold">{graded.score} / {graded.total}</span>
            </p>
            {saveState === "failed" && (
              <p className="mt-2 text-sm text-[#c0392b]">
                {saveError}
                <button
                  onClick={() => void send(graded.picks.map((r) => r.selected))}
                  className="ml-3 underline"
                >
                  もう一度送る
                </button>
              </p>
            )}
            <div className="mt-4 flex flex-wrap gap-3">
              {nextPart !== null && (
                <Link
                  to={`/stories/${storyId}/${nextPart}`}
                  className="text-sm font-semibold text-white bg-[#16233d] rounded px-5 py-3 hover:bg-[#23365c] transition-colors"
                >
                  次の話へ(第{nextPart}話)
                </Link>
              )}
              <Link
                to="/stories"
                className="text-sm font-semibold text-slate-800 border border-slate-300 rounded px-5 py-3 hover:border-[#8fae4e] transition-colors"
              >
                物語の一覧へ
              </Link>
              <EndButton onClick={session.end} />
            </div>
          </div>
        )}
      </section>
    </StoryPage>
  );
}
