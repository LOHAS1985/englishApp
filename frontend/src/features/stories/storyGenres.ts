import type { StorySummary } from "../../api/client";

/**
 * 物語のジャンル(一覧の分類)。id は backend の StoryBank.GENRES と同じ。
 * 追加するときは、両方に足す(storyGenres.test.ts と StoryBankTests が、全物語のジャンルがここにあることを確かめる)。
 */
export interface StoryGenre {
  id: string;
  label: string;
  /** どんな話か(一覧の見出しの横に出す一言) */
  hint: string;
  /** ジャンルの目印の色(点の色だけに使う。文字は色に頼らない) */
  color: string;
}

/** 一覧に出す順番 */
export const STORY_GENRES: StoryGenre[] = [
  { id: "drama", label: "人間ドラマ", hint: "愛情・友情・人生の物語", color: "#d9534f" },
  { id: "fable", label: "寓話・民話", hint: "教訓のある童話・言い伝え", color: "#8fae4e" },
  { id: "mystery", label: "ミステリー", hint: "謎解き・推理", color: "#2463a8" },
  { id: "horror", label: "ホラー・怪奇", hint: "幽霊・恐怖・不気味な話", color: "#7a5aa6" },
  { id: "adventure", label: "冒険・サバイバル", hint: "自然や極限状況との戦い", color: "#e08a1e" },
  { id: "fantasy", label: "SF・幻想", hint: "奇妙な世界・夢と現実", color: "#2a9d8f" },
  { id: "twist", label: "どんでん返し", hint: "意外な結末の短編", color: "#c0392b" },
];

export const genreOf = (story: Pick<StorySummary, "genre">): StoryGenre | undefined =>
  STORY_GENRES.find((g) => g.id === story.genre);

/** ID(st007)から、一覧に出す番号(7)。数字が無ければ 0 */
export const storyNumber = (id: string): number => Number(/(\d+)/.exec(id)?.[1] ?? 0);

/** 番号の表示。100 作品を超えても桁がそろうよう 3 桁(No.007) */
export const storyNumberLabel = (id: string): string => `No.${String(storyNumber(id)).padStart(3, "0")}`;
