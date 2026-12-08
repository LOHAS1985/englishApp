import type { StoryProgress, StorySummary } from "../../api/client";

/** 続きから読む位置(何話の何番目の段落か。段落は 0 から) */
export interface ResumePoint {
  part: number;
  paragraph: number;
}

export const progressOf = (list: StoryProgress[], storyId: string) => list.find((p) => p.storyId === storyId);

/** 続きの位置。しおりがその物語の話にあればそこ。なければ、まだ読み終えていない最初の話の先頭 */
export function resumePoint(story: StorySummary, progress: StoryProgress | undefined): ResumePoint {
  const numbers = story.parts.map((p) => p.no);
  const first = numbers[0] ?? 1;
  if (!progress) return { part: first, paragraph: 0 };
  if (numbers.includes(progress.bookmarkPart)) {
    return { part: progress.bookmarkPart, paragraph: progress.bookmarkParagraph };
  }
  return { part: numbers.find((n) => !progress.completedParts.includes(n)) ?? first, paragraph: 0 };
}

/** 読み終えた話の数(物語に無い番号は数えない) */
export function completedCount(story: StorySummary, progress: StoryProgress | undefined): number {
  if (!progress) return 0;
  return story.parts.filter((p) => progress.completedParts.includes(p.no)).length;
}

export const isFinished = (story: StorySummary, progress: StoryProgress | undefined) =>
  story.parts.length > 0 && completedCount(story, progress) === story.parts.length;

/** 読み始めているか(しおりを動かした・1話でも読み終えた) */
export const hasStarted = (progress: StoryProgress | undefined) =>
  !!progress && (progress.completedParts.length > 0 || progress.bookmarkPart > 1 || progress.bookmarkParagraph > 0);

export const totalWords = (story: StorySummary) => story.parts.reduce((sum, p) => sum + p.words, 0);

function upsert(list: StoryProgress[], storyId: string, change: (p: StoryProgress) => StoryProgress, now: string) {
  const current: StoryProgress = progressOf(list, storyId) ?? {
    storyId,
    bookmarkPart: 1,
    bookmarkParagraph: 0,
    completedParts: [],
    updatedAt: now,
  };
  const next = change(current);
  return [...list.filter((p) => p.storyId !== storyId), next];
}

/** しおりを付けた後の読み進み(サーバーの応答を待たずに画面へ反映するため) */
export function withBookmark(
  list: StoryProgress[],
  storyId: string,
  part: number,
  paragraph: number,
  now: string,
): StoryProgress[] {
  return upsert(list, storyId, (p) => ({ ...p, bookmarkPart: part, bookmarkParagraph: paragraph, updatedAt: now }), now);
}

/** 話の理解確認を終えた後の読み進み。読了に入れ、しおりを次の話の先頭へ進める(最後の話ならそのまま) */
export function withCompletion(
  list: StoryProgress[],
  storyId: string,
  part: number,
  nextPart: number | null,
  now: string,
): StoryProgress[] {
  return upsert(
    list,
    storyId,
    (p) => ({
      ...p,
      completedParts: [...new Set([...p.completedParts, part])].sort((a, b) => a - b),
      bookmarkPart: nextPart ?? p.bookmarkPart,
      bookmarkParagraph: nextPart === null ? p.bookmarkParagraph : 0,
      updatedAt: now,
    }),
    now,
  );
}

/** 読書の状況。一覧の絞り込みに使う */
export type ReadingStatus = "unread" | "reading" | "done";

export function statusOf(story: StorySummary, progress: StoryProgress | undefined): ReadingStatus {
  if (isFinished(story, progress)) return "done";
  return hasStarted(progress) ? "reading" : "unread";
}

/** 題名・日本語題・著者・番号(7 / 007 / No.7)のどれかに、入力が含まれるか。空の入力はすべて当てはまる */
export function matchesQuery(story: StorySummary, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  const number = String(Number(/(\d+)/.exec(story.id)?.[1] ?? 0));
  const digits = q.replace(/^no\.?\s*/, "");
  if (/^\d+$/.test(digits) && String(Number(digits)) === number) return true;
  return [story.title, story.titleJa, story.author].some((t) => t.toLowerCase().includes(q));
}

/** 読書中の物語のうち、いちばん最近に読んだもの(一覧の上の「続きから」に出す)。無ければ undefined */
export function latestReading(stories: StorySummary[], list: StoryProgress[]): StorySummary | undefined {
  return stories
    .filter((s) => statusOf(s, progressOf(list, s.id)) === "reading")
    .sort((a, b) => (progressOf(list, b.id)?.updatedAt ?? "").localeCompare(progressOf(list, a.id)?.updatedAt ?? ""))[0];
}
