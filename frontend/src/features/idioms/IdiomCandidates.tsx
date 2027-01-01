import { useEffect, useState, type FormEvent } from "react";
import { addIdiomCandidate, deleteIdiomCandidate, fetchIdiomCandidates, type IdiomCandidate } from "../../api/client";
import { messageOf } from "../../shared/errorMessage";

const STATUS_LABELS: Record<IdiomCandidate["status"], string> = { PENDING: "確認待ち", ADDED: "追加済み", REJECTED: "見送り" };

/** イディオムの追加候補。英語だけを入れる(意味と例文は、夜間の作業が確かめて作る) */
export default function IdiomCandidates() {
  const [candidates, setCandidates] = useState<IdiomCandidate[] | null>(null);
  const [phrase, setPhrase] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetchIdiomCandidates()
      .then((list) => !cancelled && setCandidates(list))
      .catch((e) => !cancelled && setError(messageOf(e, "追加候補の取得に失敗しました")));
    return () => {
      cancelled = true;
    };
  }, []);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError("");
    try {
      const added = await addIdiomCandidate(phrase.trim());
      setCandidates((list) => [added, ...(list ?? [])]);
      setPhrase("");
    } catch (err) {
      setError(messageOf(err, "候補の追加に失敗しました"));
    } finally {
      setSaving(false);
    }
  };

  const remove = (id: number) => {
    deleteIdiomCandidate(id)
      .then(() => setCandidates((list) => (list ?? []).filter((c) => c.id !== id)))
      .catch((e) => setError(messageOf(e, "削除に失敗しました")));
  };

  return (
    <div className="space-y-3">
      <p className="text-sm text-slate-600">英語だけ入れてください。毎晩、AIが実在を確かめて、意味と例文を付けて一覧に足します。</p>
      <form onSubmit={submit} className="flex flex-wrap gap-2">
        <input
          aria-label="追加したい語句(英語)"
          placeholder="例: on the fence"
          value={phrase}
          onChange={(e) => setPhrase(e.target.value)}
          maxLength={100}
          required
          autoCapitalize="none"
          autoCorrect="off"
          className="min-w-[12rem] flex-1 rounded border border-slate-300 bg-white px-3 py-2 text-base text-slate-900"
        />
        <button
          type="submit"
          disabled={saving}
          className="rounded bg-[#16233d] px-4 py-2 text-sm font-semibold text-white hover:bg-[#23365c] disabled:opacity-50 transition-colors"
        >
          {saving ? "追加中…" : "候補に入れる"}
        </button>
      </form>
      {error && <p className="text-sm text-[#c0392b]">{error}</p>}
      {candidates && candidates.length > 0 && (
        <ul className="space-y-1" aria-label="追加候補">
          {candidates.map((c) => (
            <li key={c.id} className="flex flex-wrap items-center gap-2 text-sm">
              <span className="font-semibold text-slate-900">{c.phrase}</span>
              <span className="rounded bg-slate-100 px-1.5 py-0.5 text-xs text-slate-600">{STATUS_LABELS[c.status]}</span>
              {c.note && <span className="text-slate-500">{c.note}</span>}
              <button type="button" onClick={() => remove(c.id)} className="ml-auto text-xs text-[#c0392b] hover:underline">
                削除
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
