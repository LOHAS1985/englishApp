import { useEffect, useState } from "react";

/**
 * 画面を開いたときに1回だけ取得する。失敗した文言は error に入り、data は null のまま。
 * load は画面の外で定義した関数を渡す(引数のない API 関数など)。毎回作り直すと、そのたびに取り直す。
 */
export function useLoad<T>(load: () => Promise<T>) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    load()
      .then(setData)
      .catch((e: Error) => setError(e.message));
  }, [load]);

  return { data, error };
}
