import { useNavigate } from "react-router-dom";
import FeatureShell from "../shared/components/FeatureShell";

/**
 * 補助の練習の一覧。本編(試験対策・単語帳・文法)の合間に、耳・読解・語彙を補う練習をまとめる。
 * 今日のメニューには入れない練習なので、ホームには入口を1つだけ置く。補助の練習を足すときは、ここに足す
 */
const TRAININGS: { label: string; path: string; note: string }[] = [
  { label: "音の聞き分け", path: "/minimal-pairs", note: "似た2語を音だけで聞き分ける" },
  { label: "ディクテーション", path: "/dictation", note: "1文ずつ聞いて書き取る" },
  { label: "シャドーイング", path: "/shadowing", note: "原音のあとについて声に出す" },
  { label: "言い換えドリル", path: "/paraphrase", note: "本文と選択肢の言い換えを結びつける" },
  { label: "物語", path: "/stories", note: "物語を読んで読解に慣れる" },
];

export default function Training() {
  const navigate = useNavigate();
  return (
    <FeatureShell title="トレーニング">
      <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {TRAININGS.map((t) => (
          <li key={t.path} className="flex">
            <button
              type="button"
              onClick={() => navigate(t.path)}
              className="flex-1 rounded-lg border border-slate-200 bg-white px-4 py-3 text-left shadow-sm transition-colors hover:border-slate-400"
            >
              <span className="block text-lg font-bold text-slate-900">{t.label}</span>
              <span className="mt-0.5 block text-sm text-slate-600">{t.note}</span>
            </button>
          </li>
        ))}
      </ul>
    </FeatureShell>
  );
}
