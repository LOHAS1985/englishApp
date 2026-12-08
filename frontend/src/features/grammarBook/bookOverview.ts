import { CHAPTERS, type ChapterInfo } from "../../content/grammarBook/chapters";
import type { Progress } from "./bookProgress";

/** 目次を区切る「部」。章の番号で決める。名前と並びは学習の流れに沿った分け方で、試験の出題区分ではない */
export interface BookPart {
  name: string;
  hint: string;
  /** 部の目印の色(番号・見出しの色だけに使う。意味は文字でも伝える) */
  color: string;
  /** ダークモードでの色(暗い背景でも読める明るさにした同じ色相。index.css の .part-color が使う) */
  colorDark: string;
  nos: number[];
}

export const BOOK_PARTS: BookPart[] = [
  { name: "土台", hint: "語の種類と文のつくり", color: "#2463a8", colorDark: "#7ab3ff", nos: [1, 2, 3, 4, 5] },
  { name: "飾りと比べ", hint: "疑問詞・形容詞・副詞・比較", color: "#2a9d8f", colorDark: "#4fd1c0", nos: [6, 7, 8, 9] },
  { name: "動詞まわり", hint: "時制から態まで", color: "#c0392b", colorDark: "#ff8a7a", nos: [10, 11, 12, 13, 14, 15, 16, 17] },
  { name: "つなぐ", hint: "接続詞・関係詞・前置詞", color: "#b86e00", colorDark: "#ffb74d", nos: [18, 19, 20] },
  { name: "仕上げ", hint: "一致・話法・倒置・書き換え", color: "#7a5aa6", colorDark: "#c4a8f5", nos: [21, 22, 23, 24] },
];

export const chaptersOf = (part: BookPart): ChapterInfo[] => CHAPTERS.filter((c) => part.nos.includes(c.no));

export type NextChapter = { chapter: ChapterInfo; resume: boolean };

/**
 * 「次に読む章」。しおりを挟んだまま読み終えていない章があればそこから続き(番号が小さいほう)、
 * なければ、読み終えていない最初の章。内容がまだ無い章は選ばない。全部読み終えていれば null
 */
export function nextChapter(progress: Progress, ready: (id: string) => boolean): NextChapter | null {
  const open = CHAPTERS.filter((c) => ready(c.id) && !progress[c.id]?.read);
  const resumed = open.find((c) => progress[c.id]?.bookmark);
  if (resumed) return { chapter: resumed, resume: true };
  const first = open[0];
  return first ? { chapter: first, resume: false } : null;
}

export interface BookSummary {
  read: number;
  total: number;
  /** 読める章(内容がある)のうち、まだ読み終えていない数 */
  unread: number;
  /** 内容がまだ無い章の数 */
  preparing: number;
  /** 確認問題の正答率(0〜100)。まだ解いていなければ null */
  quizPercent: number | null;
}

export function summarize(progress: Progress, ready: (id: string) => boolean): BookSummary {
  const read = CHAPTERS.filter((c) => progress[c.id]?.read).length;
  const written = CHAPTERS.filter((c) => ready(c.id));
  let best = 0;
  let total = 0;
  for (const c of CHAPTERS) {
    const p = progress[c.id];
    if (p?.quizBest !== undefined && p.quizTotal !== undefined && p.quizTotal > 0) {
      best += p.quizBest;
      total += p.quizTotal;
    }
  }
  return {
    read,
    total: CHAPTERS.length,
    unread: written.filter((c) => !progress[c.id]?.read).length,
    preparing: CHAPTERS.length - written.length,
    quizPercent: total > 0 ? Math.round((best / total) * 100) : null,
  };
}
