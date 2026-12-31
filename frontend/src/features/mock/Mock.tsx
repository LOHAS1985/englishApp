import { useEffect, useRef, useState } from "react";
import { useExamLock } from "../dictionary/examLock";
import {
  startMockExam,
  submitMockExam,
  type MockExamView,
  type MockItem,
  type MockKind,
  type MockResult,
  type MockSection,
  type MockSubmitSection,
} from "../../api/client";
import ListeningPlayer from "../listening/ListeningPlayer";
import { warmUpListeningAudio } from "../listening/audioPrepare";
import { PART2_AUTO_PLAY_DELAY_MS, PART2_TYPE } from "../listening/part2Units";
import { MockPage, QuestionBlock, WritingBlock } from "./MockParts";
import { LETTERS } from "../../shared/shuffle";
import ActionBar from "../../shared/components/ActionBar";
import { useQuizKeys, type QuizKeyActions } from "../../shared/quizKeys";
import { scrollIntoViewIfNeeded, scrollPassage, scrollToQuestionTop } from "../../shared/scroll";
import { useQuestionCursor } from "../../shared/useQuestionCursor";
import PassageSplit from "../../shared/components/PassageSplit";
import MockResultView from "./MockResultView";
import { formatClock, itemKey, MOCK_LABELS, numberOffsets, PART_TITLES, sectionLabel } from "./mockFormat";
import { clearMockSession, loadMockSession, saveMockSession, type MockSession } from "./mockSession";
import { messageOf } from "../../shared/errorMessage";

type Phase = "intro" | "loading" | "listening" | "reading" | "submitting" | "failed" | "result";

/** 残り時間が この秒数を切ったら、時計を赤くして知らせる */
const WARN_SECONDS = 5 * 60;

/**
 * 模試(TOEIC・英検)。本番と同じ区切り・制限時間で通して解き、終わってから採点する。
 * リスニングは1セットずつ・音声は1回だけ・戻れない。リーディング(英検は筆記)は1画面で、区切りの時間が切れたら次へ進む。
 * 区切りの順番はサーバーが決める(TOEIC はリスニング → リーディング、英検は筆記 → リスニング)。最後の区切りが終わったら提出する。
 * 提出されたときだけ結果を記録する。途中で画面を閉じても、ブラウザに保存した途中経過から再開できる(時間は進み続ける)。
 */
export default function Mock({ kind = "toeic" }: { kind?: MockKind }) {
  const [phase, setPhase] = useState<Phase>("intro");
  useExamLock(phase !== "intro" && phase !== "result");
  const [exam, setExam] = useState<MockExamView | null>(null);
  /** 問題(文章・音声)ごとの答え。キーは itemKey、値は設問ごとの記号(未解答は空) */
  const [answers, setAnswers] = useState<Record<string, string[]>>({});
  const [listeningIndex, setListeningIndex] = useState(0);
  const [result, setResult] = useState<MockResult | null>(null);
  const [error, setError] = useState("");
  /** 区切りの開始時刻と、表示の更新用の今の時刻 */
  const [sectionStart, setSectionStart] = useState(0);
  const [now, setNow] = useState(0);
  /** 前回の中断した模試(あれば、開始前の画面から再開できる) */
  const [saved, setSaved] = useState<MockSession | null>(() => {
    const session = loadMockSession();
    // 別の試験の中断は、その試験の画面から再開する
    return session && (session.exam.exam ?? "toeic") === kind ? session : null;
  });

  // 時間切れの判定と提出は、画面の再描画を待たずに最新の値を使う必要があるので ref にも持つ
  const examRef = useRef<MockExamView | null>(null);
  const answersRef = useRef<Record<string, string[]>>({});
  const sectionStartRef = useRef(0);
  /** 区切りごとの使った秒数(提出に送る) */
  const seconds = useRef<Record<string, number>>({});

  const section = (skill: MockSection["skill"]) => exam?.sections.find((s) => s.skill === skill);

  const startSection = (skill: MockSection["skill"]) => {
    const t = Date.now();
    sectionStartRef.current = t;
    setSectionStart(t);
    setNow(t);
    setPhase(skill);
  };

  /** 最後の区切りが終わったとき(または、失敗した提出をもう一度送るとき)に呼ぶ。使った秒数は区切りの終わりに確定している */
  const submit = async () => {
    const current = examRef.current;
    if (!current) return;
    setPhase("submitting");
    setError("");
    const sections: MockSubmitSection[] = current.sections.map((sec) => ({
      skill: sec.skill,
      durationSeconds: seconds.current[sec.skill] ?? 0,
      items: sec.items.map((item) => ({
        feature: item.feature,
        id: item.id,
        answers: answersRef.current[itemKey(item)] ?? [],
      })),
    }));
    try {
      setResult(await submitMockExam(sections, kind));
      clearMockSession();
      setSaved(null);
      setPhase("result");
    } catch (e) {
      // 採点に失敗しても解答は画面に残しておき、もう一度送れるようにする(自動では再送しない)
      setError(messageOf(e, "模試の採点に失敗しました"));
      setPhase("failed");
    }
  };

  /**
   * 区切りの時間を確定して、次の区切りへ進む。最後の区切りなら提出する。
   * 端末が眠っていた・時間切れの後に再開したときも、制限時間を超えて数えない
   */
  const finishSection = (skill: MockSection["skill"]) => {
    const current = examRef.current;
    if (!current) return;
    const order = current.sections.map((s) => s.skill);
    const limit = (current.sections.find((s) => s.skill === skill)?.minutes ?? 0) * 60;
    seconds.current[skill] = Math.min(Math.round((Date.now() - sectionStartRef.current) / 1000), limit || Infinity);
    const next = order[order.indexOf(skill) + 1];
    if (next) startSection(next);
    else void submit();
  };

  // 区切りの時間が切れたら次へ進む(最後の区切りなら提出)
  useEffect(() => {
    if (phase !== "listening" && phase !== "reading") return;
    const limitMs = (examRef.current?.sections.find((s) => s.skill === phase)?.minutes ?? 0) * 60 * 1000;
    const timer = window.setInterval(() => {
      const t = Date.now();
      setNow(t);
      if (t - sectionStartRef.current >= limitMs) {
        window.clearInterval(timer);
        finishSection(phase);
      }
    }, 1000);
    return () => window.clearInterval(timer);
    // 区切りが変わったときだけ作り直す(時間の判定と提出は ref の最新の値を使う)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  const start = async () => {
    setPhase("loading");
    setError("");
    clearMockSession();
    setSaved(null);
    try {
      const view = await startMockExam(kind);
      const initial: Record<string, string[]> = {};
      for (const sec of view.sections) {
        for (const item of sec.items) initial[itemKey(item)] = item.questions.map(() => "");
      }
      examRef.current = view;
      answersRef.current = initial;
      setExam(view);
      setAnswers(initial);
      setResult(null);
      setListeningIndex(0);
      seconds.current = {};
      startSection(view.sections[0].skill);
    } catch (e) {
      setError(messageOf(e, "模試の問題を用意できませんでした"));
      setPhase("intro");
    }
  };

  /** 中断した模試を続きから再開する。区切りの開始時刻はそのままなので、時間は進み続けている */
  const resume = () => {
    if (!saved) return;
    examRef.current = saved.exam;
    answersRef.current = saved.answers;
    seconds.current = { ...saved.sectionSeconds };
    sectionStartRef.current = saved.sectionStart;
    setSectionStart(saved.sectionStart);
    setNow(Date.now());
    setExam(saved.exam);
    setAnswers(saved.answers);
    setResult(null);
    setListeningIndex(saved.listeningIndex);
    setSaved(null);
    setPhase(saved.phase);
  };

  const discardSaved = () => {
    clearMockSession();
    setSaved(null);
  };

  // 解いている間は、答えと区切りの経過をブラウザに保存する(誤ってリロードしても続きから再開できる)
  useEffect(() => {
    if ((phase !== "listening" && phase !== "reading") || !exam) return;
    saveMockSession({
      phase,
      exam,
      answers,
      listeningIndex,
      sectionStart,
      sectionSeconds: seconds.current,
    });
  }, [phase, exam, answers, listeningIndex, sectionStart]);

  // リスニングは、次のセットの音声を先に読み込んでおく(本番どおり、次のセットに進んだらすぐ聞けるように)。
  // 英検は筆記のあとにリスニングなので、筆記の間に最初のセットを読み込んでおく
  useEffect(() => {
    if (phase !== "listening" && phase !== "reading") return;
    const items = exam?.sections.find((sec) => sec.skill === "listening")?.items;
    const next = phase === "listening" ? items?.[listeningIndex + 1] : items?.[0];
    if (next) warmUpListeningAudio(next.id);
  }, [phase, exam, listeningIndex]);

  // 解いている間に画面を閉じようとしたら、ブラウザの確認を出す
  useEffect(() => {
    if (phase !== "listening" && phase !== "reading" && phase !== "submitting" && phase !== "failed") return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [phase]);

  const choose = (item: MockItem, qi: number, letter: string) => {
    const key = itemKey(item);
    const next = {
      ...answersRef.current,
      [key]: (answersRef.current[key] ?? []).map((a, i) => (i === qi ? letter : a)),
    };
    answersRef.current = next;
    setAnswers(next);
  };

  /** ライティングの答案(答えは1つ目の欄に文章で入れる) */
  const writeEssay = (item: MockItem, text: string) => {
    const key = itemKey(item);
    const next = { ...answersRef.current, [key]: [text] };
    answersRef.current = next;
    setAnswers(next);
  };

  const unansweredCount = Object.values(answers).reduce((n, list) => n + list.filter((a) => a === "").length, 0);

  /** いま解いている画面の設問(リスニングは表示中のセット、筆記は全部)。数字キーが効く設問を cursor で持つ */
  const keyQuestions: { item: MockItem; qi: number }[] = (
    phase === "listening"
      ? [exam?.sections.find((sec) => sec.skill === "listening")?.items[listeningIndex]]
      : phase === "reading"
        ? (exam?.sections.find((sec) => sec.skill === "reading")?.items ?? [])
        : []
  ).flatMap((item) =>
    item && item.feature !== "writing" ? item.questions.map((_, qi) => ({ item, qi })) : [],
  );
  const cursor = useQuestionCursor(keyQuestions.length, `${phase}-${listeningIndex}`);
  const answeredList = keyQuestions.map(({ item, qi }) => Boolean(answers[itemKey(item)]?.[qi]));
  const chooseByKey = (index: number, letter: string) => {
    const target = keyQuestions[index];
    if (!target) return;
    choose(target.item, target.qi, letter);
    cursor.advance(index, answeredList);
  };
  const goToListeningSet = (next: number) => {
    scrollToQuestionTop();
    setListeningIndex(next);
  };
  const listeningCount = exam?.sections.find((sec) => sec.skill === "listening")?.items.length ?? 0;

  // キーボード: 1〜4 で解答、↑↓で設問、J・K で本文、P で音声(リスニング)、Enter で次のセット・提出
  // (区切りを終えるときは、押し間違いで進まないように確認を出す)
  const keyActions = useRef<QuizKeyActions>({});
  useEffect(() => {
    keyActions.current = {
      onChoice: (index) => {
        const target = keyQuestions[cursor.active];
        if (target && index < target.item.questions[target.qi]!.choices.length) chooseByKey(cursor.active, LETTERS[index]!);
      },
      onMove: keyQuestions.length > 1 ? cursor.move : undefined,
      onScroll: (delta) =>
        scrollPassage(delta, cursor.element(cursor.active)?.closest("[data-mock-item]")?.querySelector<HTMLElement>("[data-passage]")),
      onEnter: () => {
        if (phase === "intro") {
          // 中断した模試があるときは、破棄してしまわないようにボタンで選ぶ
          if (!saved) void start();
          return;
        }
        if (phase === "failed") {
          void submit();
          return;
        }
        // 未解答があれば、まずその設問へ移る。そこでもう一度 Enter を押せば、未解答のまま進める
        const open = answeredList.indexOf(false);
        if (open !== -1 && open !== cursor.active) {
          cursor.setActive(open);
          scrollIntoViewIfNeeded(cursor.element(open));
          return;
        }
        if (phase === "listening") {
          if (listeningIndex < listeningCount - 1) goToListeningSet(listeningIndex + 1);
          else if (window.confirm("リスニングを終えますか?(戻れません)")) finishSection("listening");
        } else if (phase === "reading") {
          if (window.confirm("この区切りを終えますか?(戻れません)")) {
            scrollToQuestionTop();
            finishSection("reading");
          }
        }
      },
    };
  });
  useQuizKeys(phase === "intro" || phase === "listening" || phase === "reading" || phase === "failed", keyActions);

  if (phase === "intro" || phase === "loading") {
    return (
      <MockPage>
        <h1 className="font-bold text-2xl text-slate-900 mb-6">{MOCK_LABELS[kind].title}</h1>
        {saved && (
          <div className="mb-6 border border-amber-200 bg-amber-50 rounded p-4">
            <p className="text-sm font-semibold text-slate-900 mb-1">中断した模試があります</p>
            <p className="text-sm text-slate-700 mb-3">
              {sectionLabel(saved.phase, kind)}・残り約{" "}
              {Math.max(
                0,
                Math.round(
                  ((saved.exam.sections.find((s) => s.skill === saved.phase)?.minutes ?? 0) * 60 -
                    (saved.savedAt - saved.sectionStart) / 1000) /
                    60,
                ),
              )}{" "}
              分
            </p>
            <div className="flex gap-3">
              <button
                onClick={resume}
                disabled={phase === "loading"}
                className="text-sm font-semibold text-white bg-[#8fae4e] rounded px-4 py-2 hover:bg-[#7a9843] disabled:bg-slate-400 transition-colors"
              >
                続きから再開する
              </button>
              <button
                onClick={discardSaved}
                className="text-sm font-semibold text-slate-600 bg-white border border-slate-200 rounded px-4 py-2 hover:border-slate-400 transition-colors"
              >
                破棄する
              </button>
            </div>
          </div>
        )}
        <p className="text-sm text-slate-700 mb-6">{MOCK_LABELS[kind].outline}</p>
        {error && <p className="text-sm text-[#c0392b] mb-4">{error}</p>}
        <button
          onClick={start}
          disabled={phase === "loading"}
          className="text-sm font-semibold text-white bg-[#16233d] rounded px-5 py-3 hover:bg-[#23365c] disabled:bg-slate-400 transition-colors"
        >
          {phase === "loading" ? "問題を用意しています…" : "模試を始める"}
        </button>
      </MockPage>
    );
  }

  if (phase === "submitting") {
    return (
      <MockPage>
        <p className="text-sm text-slate-500">採点しています…</p>
      </MockPage>
    );
  }

  if (phase === "failed") {
    return (
      <MockPage>
        <p className="text-sm text-[#c0392b] mb-4">{error}</p>
        <p className="text-sm text-slate-600 mb-6">解答はこの画面に残っています。もう一度送ってください。</p>
        <button
          onClick={() => void submit()}
          className="text-sm font-semibold text-white bg-[#16233d] rounded px-5 py-3 hover:bg-[#23365c] transition-colors"
        >
          もう一度送る
        </button>
      </MockPage>
    );
  }

  if (phase === "result" && result) {
    return (
      <MockPage>
        <MockResultView result={result} onRetry={() => setPhase("intro")} />
      </MockPage>
    );
  }

  if (!exam) return null;
  const limit = section(phase === "reading" ? "reading" : "listening")?.minutes ?? 0;
  /** 最後の区切り(提出の前の区切り)。TOEIC はリーディング、英検はリスニング */
  const lastSection = exam.sections[exam.sections.length - 1]?.skill;
  const remaining = Math.max(0, limit * 60 - Math.floor((now - sectionStart) / 1000));
  const clock = (
    <span
      className={`font-mono text-lg font-semibold ${remaining <= WARN_SECONDS ? "text-[#c0392b]" : "text-slate-900"}`}
    >
      残り {formatClock(remaining)}
    </span>
  );

  if (phase === "listening") {
    const items = section("listening")?.items ?? [];
    const item = items[listeningIndex];
    if (!item) return null;
    const offsets = numberOffsets(items);
    const isLast = listeningIndex === items.length - 1;
    return (
      <MockPage>
        <div className="flex items-center justify-between mb-4">
          <p className="text-sm font-semibold text-slate-700">
            リスニング {listeningIndex + 1} / {items.length} セット
          </p>
          {clock}
        </div>
        {item.situation && (
          <p className="text-sm text-slate-700 bg-amber-50 border border-amber-200 rounded p-3 mb-4">
            <span className="font-semibold">Situation: </span>
            {item.situation}
          </p>
        )}
        {item.graphic && (
          <pre className="text-xs sm:text-sm font-mono text-slate-800 bg-white border border-slate-300 rounded p-3 mb-4 overflow-x-auto">
            {item.graphic}
          </pre>
        )}
        {PART_TITLES[item.type] && (listeningIndex === 0 || items[listeningIndex - 1].type !== item.type) && (
          <h2 className="font-bold text-lg text-slate-900 mb-3 border-b border-slate-200 pb-2">
            {PART_TITLES[item.type]}
          </h2>
        )}
        {item.image && (
          <img
            src={`${import.meta.env.BASE_URL}${item.image.src}`}
            alt="Part 1 の写真"
            className="w-full max-w-md mx-auto rounded border border-slate-200 mb-4"
          />
        )}
        <ListeningPlayer
          key={item.id}
          setId={item.id}
          allowReplay={false}
          autoPlay
          autoPlayDelayMs={item.type === PART2_TYPE ? PART2_AUTO_PLAY_DELAY_MS : 0}
          hotkey
        />
        <div className="space-y-5 mt-6">
          {item.questions.map((q, qi) => (
            <QuestionBlock
              key={qi}
              no={offsets[listeningIndex] + qi + 1}
              question={q.question}
              choices={q.choices}
              value={answers[itemKey(item)]?.[qi] ?? ""}
              onChange={(letter) => chooseByKey(qi, letter)}
              active={item.questions.length > 1 && cursor.active === qi}
              blockRef={cursor.setElement(qi)}
            />
          ))}
        </div>
        <ActionBar className="mt-8 justify-between">
          <p className="text-xs text-slate-500">未解答 {unansweredCount} 問(全体)</p>
          <button
            onClick={() => (isLast ? finishSection("listening") : goToListeningSet(listeningIndex + 1))}
            className="text-sm font-semibold text-white bg-[#16233d] rounded px-5 py-3 hover:bg-[#23365c] transition-colors"
          >
            {isLast ? (lastSection === "listening" ? "リスニングを終えて提出する" : "リスニングを終える") : "次のセット"}
          </button>
        </ActionBar>
      </MockPage>
    );
  }

  // リーディング(TOEIC は Part 5 → 6 → 7、英検は大問1 → 2 → 3 → ライティングの順に、1画面で解く)
  const items = section("reading")?.items ?? [];
  const offsets = numberOffsets(items);
  const unansweredReading = items.reduce(
    (n, item) => n + (answers[itemKey(item)] ?? []).filter((a) => a === "").length,
    0,
  );
  const readingIsLast = lastSection === "reading";
  const readingLabel = sectionLabel("reading", kind);
  return (
    <MockPage wide>
      <div className="sticky top-0 z-10 -mx-5 sm:-mx-8 px-5 sm:px-8 py-3 bg-white/95 border-b border-slate-200 flex items-center justify-between mb-6">
        <p className="text-sm font-semibold text-slate-700">
          {readingLabel}(未解答 {unansweredReading} 問)
        </p>
        <div className="flex items-center gap-4">
          {clock}
          <button
            onClick={() => {
              const question = readingIsLast ? "提出しますか?" : `${readingLabel}を終えてリスニングに進みますか?(戻れません)`;
              if (unansweredReading > 0 && !window.confirm(`未解答が ${unansweredReading} 問あります。${question}`)) return;
              finishSection("reading");
            }}
            className="text-sm font-semibold text-white bg-[#8fae4e] rounded px-4 py-2 hover:bg-[#7a9843] transition-colors"
          >
            {readingIsLast ? "提出する" : "リスニングに進む"}
          </button>
        </div>
      </div>
      <div className="space-y-10">
        {items.map((item, idx) => {
          const heading = idx === 0 || items[idx - 1].type !== item.type ? PART_TITLES[item.type] : null;
          /** 長文読解は PC の幅で本文と設問を左右に並べる。ほかの問題は、広げたカードの中でもいつもの幅にする */
          const split = item.feature === "reading" && !!item.passage;
          const passage = item.passage && (
            <div
              className={`mb-4 text-slate-800 whitespace-pre-wrap ${
                item.feature === "grammar" || item.feature === "vocab"
                  ? "text-base"
                  : "font-serif text-[0.9375rem] leading-7 border border-slate-200 rounded-md p-4 bg-slate-50"
              }`}
            >
              {item.passage}
            </div>
          );
          const graphic = item.graphic && (
            <pre className="text-xs sm:text-sm font-mono text-slate-800 bg-white border border-slate-300 rounded p-3 mb-4 overflow-x-auto">
              {item.graphic}
            </pre>
          );
          /** この区切りの中で、この項目の最初の設問が何番目か(キー操作の対象) */
          const firstIndex = keyQuestions.findIndex((k) => k.item === item);
          const questions = (
            <div className="space-y-4">
              {item.questions.map((q, qi) => (
                <QuestionBlock
                  key={qi}
                  collapsible={split}
                  no={offsets[idx] + qi + 1}
                  question={q.question}
                  choices={q.choices}
                  value={answers[itemKey(item)]?.[qi] ?? ""}
                  onChange={(letter) => chooseByKey(firstIndex + qi, letter)}
                  active={cursor.active === firstIndex + qi}
                  blockRef={cursor.setElement(firstIndex + qi)}
                />
              ))}
            </div>
          );
          return (
            <div key={itemKey(item)} data-mock-item className={split ? undefined : "lg:mx-auto lg:max-w-[43.5rem]"}>
              {heading && <h2 className="font-bold text-lg text-slate-900 mb-4 border-b border-slate-200 pb-2">{heading}</h2>}
              {item.feature === "writing" ? (
                <WritingBlock
                  title={item.title}
                  instruction={item.situation}
                  passage={item.passage}
                  minWords={item.type === "eiken-summary" ? 60 : 120}
                  maxWords={item.type === "eiken-summary" ? 70 : 150}
                  value={answers[itemKey(item)]?.[0] ?? ""}
                  onChange={(text) => writeEssay(item, text)}
                />
              ) : split ? (
                <PassageSplit
                  belowToolbar
                  passage={
                    <>
                      {passage}
                      {graphic}
                    </>
                  }
                >
                  {questions}
                </PassageSplit>
              ) : (
                <>
                  {passage}
                  {graphic}
                  {questions}
                </>
              )}
            </div>
          );
        })}
      </div>
    </MockPage>
  );
}
