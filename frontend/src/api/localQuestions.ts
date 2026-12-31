import { enqueueAnswer, historyRows, refreshHistory, type PracticeFeature } from "./outbox";
import { isChunkLoadError, reloadForStaleChunk } from "../shared/staleChunk";
import { attemptsFromRows, difficultyTarget, pick, type AnswerRow } from "./picker";
import { getJson } from "./http";
import { ALL_SEEN_MESSAGE, markSeen, seenIn } from "../shared/sessionSeen";
import { PART2_TYPE, parsePart2Unit, part2UnitId } from "../features/listening/part2Units";

/**
 * 画面に同梱した問題集(src/generated/questions/*.json。QuestionExportTests が書き出す)からの出題と採点。
 * サーバーの起動を待たずに問題を出すため、出題・採点は画面で行い、記録だけを裏でサーバーに送る
 * (サーバーは同じ解答 API で採点し直して保存し、学習ログ・復習・レベルに反映する)。
 */

interface Choice {
  label: string;
  text: string;
}

export interface LocalChoiceQuestion {
  id: string;
  /** 文法項目(教科書へのリンクに使う) */
  point?: string;
  sentence: string;
  choices: Choice[];
  answer: string;
  explanation: string;
  translation: string;
  difficulty: number;
}

export interface LocalSetQuestion {
  question: string;
  choices: string[];
  answer: string;
  explanation: string;
}

export interface LocalQuestionSet {
  id: string;
  type: string;
  title: string;
  passage: string | null;
  situation: string | null;
  graphic: string | null;
  /** 写真を見る問題(TOEIC Part 1)の写真。無ければ null */
  image: { src: string; credit: string } | null;
  script: string | null;
  translation: string | null;
  questions: LocalSetQuestion[];
  difficulty: number;
  theme: string | null;
}

/** 4択の出題分(答え・解説・和訳は answers/ の別ファイル) */
type PublicChoiceQuestion = Omit<LocalChoiceQuestion, "answer" | "explanation" | "translation">;

interface ChoiceAnswer {
  id: string;
  answer: string;
  explanation: string;
  translation: string;
}

/** セット問題の出題分。translation と各設問の答え・解説は answers/ の別ファイル */
type PublicQuestionSet = Omit<LocalQuestionSet, "translation" | "questions"> & {
  questions: { question: string; choices: string[] }[];
};

interface SetAnswers {
  id: string;
  translation?: string | null;
  questions: { answer: string; explanation: string }[];
}

// 文法・語彙は機能ごとに1ファイル、読解・リスニングは形式(type)ごとに1ファイル(別チャンク)にして、
// 開いた形式の分だけ読み込む(読解の TOEIC Part 7 だけで約 580KB。全形式だと 1.3MB を超える)。
// 答え・解説・和訳は全体の約半分を占めるので、別ファイル(answers/)にして、最初の問題を出した後に裏で読み込む
const choiceLoaders = import.meta.glob<unknown[]>("../generated/questions/*.json", { import: "default" });
const setLoaders = import.meta.glob<unknown[]>("../generated/questions/*/*.json", { import: "default" });
const choiceAnswerLoaders = import.meta.glob<unknown[]>("../generated/questions/answers/*.json", { import: "default" });
const setAnswerLoaders = import.meta.glob<unknown[]>("../generated/questions/answers/*/*.json", { import: "default" });
const indexLoader = import.meta.glob<SetIndex>("../generated/questions/index.json", { import: "default" });

/** セット ID → 形式(index.json)。形式を知らずに ID だけで引くとき(採点・台本)に使う */
type SetIndex = Record<SetFeature, Record<string, string>>;

interface Bank<T> {
  all: T[];
  byId: Map<string, T>;
}

const banks = new Map<string, Promise<Bank<{ id: string }>>>();

function toBank<T extends { id: string }>(items: unknown[]): Bank<T> {
  const all = items as T[];
  return { all, byId: new Map(all.map((q) => [q.id, q])) };
}

function cached<T extends { id: string }>(key: string, load: () => Promise<unknown[]>): Promise<Bank<T>> {
  if (!banks.has(key)) {
    // 読み込みに失敗したら次回やり直せるよう、失敗した Promise は残さない
    const promise = load().then((items) => toBank<{ id: string }>(items));
    promise.catch((e) => {
      banks.delete(key);
      // デプロイ後の古い画面では chunk の名前が変わっていて取れない。読み込み直せば最新の画面になる
      if (isChunkLoadError(e)) reloadForStaleChunk();
    });
    banks.set(key, promise);
  }
  return banks.get(key) as Promise<Bank<T>>;
}

function loadChoiceBank(feature: ChoiceFeature): Promise<Bank<PublicChoiceQuestion>> {
  return cached<PublicChoiceQuestion>(feature, () => {
    const loader = choiceLoaders[`../generated/questions/${feature}.json`];
    if (!loader) throw new Error(`問題集が見つかりません: ${feature}`);
    return loader();
  });
}

function loadChoiceAnswers(feature: ChoiceFeature): Promise<Bank<ChoiceAnswer>> {
  return cached<ChoiceAnswer>(`answers/${feature}`, () => {
    const loader = choiceAnswerLoaders[`../generated/questions/answers/${feature}.json`];
    if (!loader) throw new Error(`答えの問題集が見つかりません: ${feature}`);
    return loader();
  });
}

/** 答え側を裏で読み込んでおく(解答するときに待たせない)。失敗しても出題は続け、解答時にもう一度読む */
function prefetch(load: () => Promise<unknown>) {
  void load().catch(() => undefined);
}

/** ID から4択の問題を引く(答え・解説・和訳を含む) */
async function findChoice(feature: ChoiceFeature, id: string): Promise<LocalChoiceQuestion | undefined> {
  const q = (await loadChoiceBank(feature)).byId.get(id);
  if (!q) return undefined;
  const a = (await loadChoiceAnswers(feature)).byId.get(id);
  return a ? { ...q, answer: a.answer, explanation: a.explanation, translation: a.translation } : undefined;
}

function loadSetBank(feature: SetFeature, type: string): Promise<Bank<PublicQuestionSet>> {
  return cached<PublicQuestionSet>(`${feature}/${type}`, () => {
    const loader = setLoaders[`../generated/questions/${feature}/${type}.json`];
    if (!loader) throw new Error(`この形式の問題はまだ登録されていません: ${type}`);
    return loader();
  });
}

function loadSetAnswers(feature: SetFeature, type: string): Promise<Bank<SetAnswers>> {
  return cached<SetAnswers>(`answers/${feature}/${type}`, () => {
    const loader = setAnswerLoaders[`../generated/questions/answers/${feature}/${type}.json`];
    if (!loader) throw new Error(`この形式の答えが見つかりません: ${type}`);
    return loader();
  });
}

let setIndex: Promise<SetIndex> | null = null;

function loadSetIndex(): Promise<SetIndex> {
  if (!setIndex) {
    const loader = indexLoader["../generated/questions/index.json"];
    setIndex = loader().catch((e) => {
      setIndex = null;
      throw e;
    });
  }
  return setIndex;
}

/** 出題したセットの形式。出題した直後の採点・台本は、index.json を読まずにここから引く */
const typeOfSet = new Map<string, string>();

async function setTypeOf(feature: SetFeature, setId: string): Promise<string | undefined> {
  return typeOfSet.get(setId) ?? (await loadSetIndex())[feature][setId];
}

/** 出題分だけのセット(台本・復習の出題に使う。答えは読み込まない) */
async function findPublicSet(feature: SetFeature, setId: string): Promise<PublicQuestionSet | undefined> {
  const type = await setTypeOf(feature, setId);
  return type ? (await loadSetBank(feature, type)).byId.get(setId) : undefined;
}

/** 答え・解説・和訳まで含むセット。答えのファイルが無い・設問の数が合わないときは undefined */
async function findSet(feature: SetFeature, setId: string): Promise<LocalQuestionSet | undefined> {
  const set = await findPublicSet(feature, setId);
  if (!set) return undefined;
  const answers = (await loadSetAnswers(feature, set.type)).byId.get(setId);
  if (!answers || answers.questions.length !== set.questions.length) return undefined;
  return {
    ...set,
    translation: answers.translation ?? null,
    questions: set.questions.map((q, i) => ({ ...q, ...answers.questions[i] })),
  };
}

/** 問題集と解答履歴から次の問題を選ぶ。履歴は裏で取り直し、今回は保存済みの履歴で選ぶ(待たない) */
function chooseId<T extends { id: string; difficulty: number }>(
  feature: PracticeFeature,
  candidates: T[],
  exclude: string | null | undefined,
  level: number | undefined,
  /** 解答履歴を、候補の単位に読み替える(TOEIC Part 2 は設問ごとが1問) */
  toUnitRows: (rows: AnswerRow[]) => AnswerRow[] = (rows) => rows,
) {
  void refreshHistory(feature);
  const rows = toUnitRows(historyRows(feature));
  const pool = level ? candidates.filter((q) => q.difficulty === level) : candidates;
  if (pool.length === 0) throw new Error("この難易度の問題はまだ登録されていません");
  const difficultyOf = new Map(pool.map((q) => [q.id, q.difficulty]));
  const ids = pool.map((q) => q.id);
  const difficulty = (id: string) => difficultyOf.get(id) ?? 2;
  // 難易度を選んだときはその難易度だけから出す。自動のときは直近に解いた問題の難易度と正答率から目標を決める
  const target = level ? null : difficultyTarget(rows, new Set(ids), difficulty);
  // ホームに戻るまでに出した問題は出さない(間違えた問題の出し直しも、次にこの画面を開いたときにする)
  const seen = seenIn(feature);
  const fresh = ids.filter((id) => !seen.has(id));
  if (fresh.length === 0) throw new Error(ALL_SEEN_MESSAGE);
  const id = pick(fresh, attemptsFromRows(rows), exclude, difficulty, target);
  markSeen(feature, id);
  return id;
}

// --- 4択短文問題(文法・語彙) ---

type ChoiceFeature = "grammar" | "vocab";

export async function pickChoiceQuestion(
  feature: ChoiceFeature,
  exclude?: string | null,
  level?: number,
) {
  const bank = await loadChoiceBank(feature);
  const q = bank.byId.get(chooseId(feature, bank.all, exclude, level));
  if (!q) throw new Error("問題が見つかりません");
  prefetch(() => loadChoiceAnswers(feature));
  return { id: q.id, sentence: q.sentence, choices: q.choices, difficulty: q.difficulty, point: q.point };
}

/**
 * 画面で採点して結果をすぐ返し、記録は送信待ちの列に入れる。
 * 問題集に無い問題(サーバーの復習モードで出た古い問題など)は null を返すので、呼び出し側がサーバーで採点する。
 */
export async function gradeChoiceQuestion(
  feature: ChoiceFeature,
  questionId: string,
  selectedChoice: string,
  durationSeconds?: number,
) {
  const q = await findChoice(feature, questionId);
  if (!q) return null;
  const correct = q.answer === selectedChoice.trim().toUpperCase();
  enqueueAnswer(feature, `/api/${feature}/answer`, { questionId, selectedChoice, durationSeconds }, [
    { itemId: questionId, questionNo: 1, correct },
  ]);
  return { correct, correctChoice: q.answer, explanation: q.explanation, translation: q.translation };
}

// --- セット問題(読解・リスニング) ---

type SetFeature = "reading" | "listening";

/** 問いかけと選択肢を音声だけで出す形式。解答前は文字を渡さない(サーバーの QuestionSetPractice と同じ) */
const AUDIO_ONLY_TYPES = new Set(["toeic-part1", "toeic-part2"]);

export async function countSetTypes(feature: SetFeature) {
  const counts: Record<string, number> = {};
  for (const type of Object.values((await loadSetIndex())[feature])) counts[type] = (counts[type] ?? 0) + 1;
  return counts;
}

/** TOEIC Part 2 の履歴は、セットIDと設問番号の行を、1問ごとの ID の行に読み替える(5問1セットで解いた記録も同じ扱い) */
const part2Rows = (rows: AnswerRow[]): AnswerRow[] =>
  rows.map((r) => ({ itemId: part2UnitId(r.itemId, r.questionNo), questionNo: 1, correct: r.correct }));

/** TOEIC Part 2 の問題集を1問ずつに分ける。難易度は設問ごとに付いている */
function part2Units(sets: PublicQuestionSet[]): PublicQuestionSet[] {
  return sets.flatMap((set) =>
    set.questions.map((q, i) => ({
      ...set,
      id: part2UnitId(set.id, i + 1),
      difficulty: (q as { difficulty?: number }).difficulty ?? set.difficulty,
      questions: [q],
    })),
  );
}

/** 間違えたことがある設問のうち、最後の解答が不正解のもの(復習で、サーバーが設問番号を返さないときに使う) */
function wrongQuestionNo(setId: string): number {
  const latest = new Map<number, boolean | null>();
  for (const r of historyRows("listening")) {
    if (r.itemId === setId && !latest.has(r.questionNo)) latest.set(r.questionNo, r.correct);
  }
  return [...latest].find(([, correct]) => correct === false)?.[0] ?? 1;
}

/**
 * 復習のセット(今日復習する設問を含むセット)。どのセットかはサーバーが決め(間違えた設問の復習日で決まる)、
 * 中身は画面に同梱した問題集から出す
 */
async function pickReviewSet(feature: SetFeature, exclude?: string | null): Promise<PublicQuestionSet> {
  const query = exclude ? `?exclude=${encodeURIComponent(exclude)}` : "";
  const { setId, questionNo } = await getJson<{ setId: string; questionNo?: string }>(
    `/api/${feature}/practice/review${query}`,
    "今日の復習の取得に失敗しました",
  );
  const set = await findPublicSet(feature, setId);
  if (!set) throw new Error("問題が見つかりません");
  if (set.type !== PART2_TYPE) return set;
  const no = Number(questionNo) || wrongQuestionNo(setId);
  return part2Units([set])[no - 1] ?? part2Units([set])[0]!;
}

export async function pickQuestionSet(
  feature: SetFeature,
  type: string,
  exclude?: string | null,
  level?: number,
  review = false,
) {
  let set: PublicQuestionSet | undefined;
  if (review) {
    set = await pickReviewSet(feature, exclude);
  } else {
    const bank = await loadSetBank(feature, type);
    if (type === PART2_TYPE) {
      const units = part2Units(bank.all);
      const id = chooseId(feature, units, exclude, level, part2Rows);
      set = units.find((u) => u.id === id);
    } else {
      set = bank.byId.get(chooseId(feature, bank.all, exclude, level));
    }
  }
  if (!set) throw new Error("問題が見つかりません");
  typeOfSet.set(parsePart2Unit(set.id)?.setId ?? set.id, set.type);
  const answersType = set.type;
  prefetch(() => loadSetAnswers(feature, answersType));
  const audioOnly = AUDIO_ONLY_TYPES.has(set.type);
  return {
    id: set.id,
    type: set.type,
    title: set.title,
    passage: set.passage,
    situation: set.situation,
    graphic: set.graphic,
    image: set.image,
    questions: set.questions.map((q) =>
      audioOnly
        ? { question: "", choices: q.choices.map(() => "") }
        : { question: q.question, choices: q.choices },
    ),
    difficulty: set.difficulty,
    theme: set.theme,
  };
}

export async function gradeQuestionSet(
  feature: SetFeature,
  setId: string,
  answers: string[],
  durationSeconds?: number,
) {
  const unit = parsePart2Unit(setId);
  const baseId = unit?.setId ?? setId;
  const set = await findSet(feature, baseId);
  if (!set) throw new Error("問題が見つかりません。再度出題してください。");
  const questions = unit ? set.questions.slice(unit.questionNo - 1, unit.questionNo) : set.questions;
  const results = questions.map((q, i) => {
    const selected = (answers[i] ?? "").trim().toUpperCase();
    return { correct: q.answer === selected, selected, answer: q.answer, explanation: q.explanation };
  });
  // サーバーは設問1から順に保存するので、履歴(新しい順)には最後の設問から入れる
  const rows: AnswerRow[] = results
    .map((r, i) => ({ itemId: baseId, questionNo: unit?.questionNo ?? i + 1, correct: r.correct }))
    .reverse();
  // Part 2 の1問は、設問番号を付けて送る(サーバーはその設問だけを採点して記録する)
  const body = { setId: baseId, answers, durationSeconds, ...(unit ? { questionNo: unit.questionNo } : {}) };
  enqueueAnswer(feature, `/api/${feature}/practice/${unit ? "answer-question" : "answer"}`, body, rows);
  return {
    score: results.filter((r) => r.correct).length,
    total: results.length,
    results,
    script: set.script,
    translation: set.translation,
  };
}

/** 間違えた問題の一覧で、ID から問題を引く(答え・解説を含む)。問題集に無ければ undefined */
export async function findChoiceQuestion(feature: ChoiceFeature, id: string) {
  return findChoice(feature, id);
}

/** 間違えた問題の一覧で、ID からセットを引く(答え・解説を含む)。問題集に無ければ undefined */
export async function findQuestionSet(feature: SetFeature, setId: string) {
  return findSet(feature, setId);
}

/** ブラウザの読み上げ機能で再生するための台本 */
export async function localScript(setId: string) {
  // 台本は同梱していない(null)ことが多い。形式が引けなくても、呼び出し側がサーバーから取るので null を返す
  // (Part 2 の1問の ID は問題集に無いので null になり、呼び出し側がセットの台本を取って切り出す)
  return (await findPublicSet("listening", setId).catch(() => undefined))?.script ?? null;
}
