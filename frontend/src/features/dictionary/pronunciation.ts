import { pronunciationOf } from "./ejdict";
import { loadBucket } from "./lookup";

/**
 * 英単語の発音記号。単語帳の同梱語は取り出し済みの一覧(virtual:wordbook-pronunciations)から引き、
 * それ以外(利用者が登録した語)は辞書の分割ファイルから引く。無ければ null
 */
export async function wordPronunciation(word: string): Promise<string | null> {
  const term = word.trim().toLowerCase();
  const bundled = (await import("virtual:wordbook-pronunciations")).default;
  if (Object.hasOwn(bundled, term)) return bundled[term] || null;
  const bucket = await loadBucket(term);
  return Object.hasOwn(bucket, term) ? pronunciationOf(bucket[term]) : null;
}
