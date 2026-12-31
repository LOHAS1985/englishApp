/**
 * 問題の解答後に教科書へ移ったとき、元の問題へ戻るための情報。
 * リンクの state(ブラウザの履歴に載る)で渡すので、教科書の中で章を移っても、画面を読み込み直しても残る。
 * 戻り先の問題画面は、保存しておいた途中の状態(`quizResume`)から、同じ問題・結果のまま開き直す。
 */
export interface BookReturn {
  /** 戻り先のパス(検索条件つき。例: /grammar?level=2) */
  path: string;
  /** 戻るリンクの文言(例: Part 5 の問題に戻る) */
  label: string;
}

export function bookReturnState(path: string, label: string): { bookReturn: BookReturn } {
  return { bookReturn: { path, label } };
}

/** location.state から戻り先を取り出す。形が違うもの・教科書の中や外部への移動になるものは null */
export function readBookReturn(state: unknown): BookReturn | null {
  if (typeof state !== "object" || state === null) return null;
  const value = (state as { bookReturn?: unknown }).bookReturn;
  if (typeof value !== "object" || value === null) return null;
  const { path, label } = value as Partial<BookReturn>;
  if (typeof path !== "string" || typeof label !== "string" || !label) return null;
  if (!path.startsWith("/") || path.startsWith("//") || path.startsWith("/grammar-book")) return null;
  return { path, label };
}
