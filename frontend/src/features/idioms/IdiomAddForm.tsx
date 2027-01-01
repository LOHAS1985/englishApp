import { useState, type FormEvent } from "react";
import { addMyIdiom, type Idiom } from "../../api/client";
import { messageOf } from "../../shared/errorMessage";
import { markPhrase } from "./idiomRules";

const INPUT = "w-full rounded border border-slate-300 bg-white px-3 py-2 text-base text-slate-900";

/** イディオムを追加する欄。一覧と辞書で使う。例文は省略できる(省略した語句は4択だけに出る) */
export default function IdiomAddForm({
  initialPhrase = "",
  initialMeaning = "",
  onAdded,
  onCancel,
}: {
  initialPhrase?: string;
  initialMeaning?: string;
  onAdded: (idiom: Idiom) => void;
  onCancel: () => void;
}) {
  const [phrase, setPhrase] = useState(initialPhrase);
  const [meaningJa, setMeaningJa] = useState(initialMeaning);
  const [example, setExample] = useState("");
  const [exampleJa, setExampleJa] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const marked = markPhrase(example, phrase);
    if (marked === null) {
      setError("例文の中に語句が見つかりません。空欄にする部分を **…** で囲んでください");
      return;
    }
    setSaving(true);
    setError("");
    try {
      onAdded(await addMyIdiom({ phrase: phrase.trim(), meaningJa: meaningJa.trim(), example: marked, exampleJa: exampleJa.trim() }));
    } catch (err) {
      setError(messageOf(err, "イディオムの追加に失敗しました"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-3" aria-label="イディオムを追加">
      <label className="block text-sm text-slate-700">
        語句(2語以上)
        <input value={phrase} onChange={(e) => setPhrase(e.target.value)} maxLength={100} required autoCapitalize="none" autoCorrect="off" className={INPUT} />
      </label>
      <label className="block text-sm text-slate-700">
        意味(日本語)
        <input value={meaningJa} onChange={(e) => setMeaningJa(e.target.value)} maxLength={200} required className={INPUT} />
      </label>
      <label className="block text-sm text-slate-700">
        例文(任意。入れると穴埋めにも出ます)
        <input value={example} onChange={(e) => setExample(e.target.value)} maxLength={290} autoCapitalize="none" className={INPUT} />
      </label>
      <label className="block text-sm text-slate-700">
        例文の訳(任意)
        <input value={exampleJa} onChange={(e) => setExampleJa(e.target.value)} maxLength={300} className={INPUT} />
      </label>
      {error && <p className="text-sm text-[#c0392b]">{error}</p>}
      <div className="flex gap-3">
        <button
          type="submit"
          disabled={saving}
          className="rounded bg-[#16233d] px-4 py-2 text-sm font-semibold text-white hover:bg-[#23365c] disabled:opacity-50 transition-colors"
        >
          {saving ? "追加中…" : "追加する"}
        </button>
        <button type="button" onClick={onCancel} className="text-sm text-slate-500 hover:text-slate-900">
          やめる
        </button>
      </div>
    </form>
  );
}
