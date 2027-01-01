import { fetchMyIdioms, loadIdioms, type Idiom } from "../../api/client";

/** 同梱の一覧に、追加した語句を足して返す。追加分が取れなくても、同梱の一覧で練習できる */
export async function loadWithMine(): Promise<Idiom[]> {
  const [bundled, mine] = await Promise.all([loadIdioms(), fetchMyIdioms().catch((): Idiom[] => [])]);
  return [...bundled, ...mine];
}
