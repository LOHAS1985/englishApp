import { useSearchParams } from "react-router-dom";
import Header from "../../shared/components/Header";
import DictionarySearch from "./DictionarySearch";

export default function Dictionary() {
  // 調べた語は URL に残す(戻る・再読み込みで消えないように。入力のたびに履歴は増やさない)
  const [searchParams, setSearchParams] = useSearchParams();
  const query = searchParams.get("q") ?? "";

  return (
    <div className="min-h-screen bg-[#f0f2f5] text-slate-900">
      <Header />
      <div className="max-w-[840px] mx-auto px-4 sm:px-6 py-8">
        <h1 className="mb-4 text-xl font-bold text-slate-900">辞書</h1>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <DictionarySearch query={query} onQueryChange={(q) => setSearchParams(q ? { q } : {}, { replace: true })} autoFocus />
        </div>
        <p className="mt-3 text-xs text-slate-500">
          英和辞書データはパブリックドメインの EJDict を使っています。日本語から英単語は引けません。
        </p>
      </div>
    </div>
  );
}
