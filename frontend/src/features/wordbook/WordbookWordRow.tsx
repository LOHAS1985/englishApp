import { useState } from "react";
import type { WordbookColor, WordbookWord } from "../../api/client";
import ColorButtons from "./ColorButtons";
import ImportantStar from "./ImportantStar";
import PronounceButton from "./PronounceButton";
import SenseList from "./SenseList";
import { LEVEL_LABELS, dueLabel } from "./wordbookRules";

/** 例文の修正欄の内容 */
export type ExampleDraft = { en: string; answer: string; ja: string };

/** 訳が揃うまでの表示。FAILED は翌日の調査で取り直す */
function translationNote(word: WordbookWord): string | null {
  if (word.translationStatus === "DONE") return null;
  return word.translationStatus === "FAILED" ? "訳を取得できず(翌日に再調査)" : "訳を調査中";
}

/**
 * 一覧の1語。訳と例文はこの行の中で直す。保存は親が行い、成功したら true を返して編集を閉じる。
 * 編集の入力は語ごとに持つので、一覧を絞り込んでも入力中の内容は行ごとに残る。
 */
export default function WordbookWordRow({
  word,
  today,
  onChangeColor,
  onChangeImportant,
  onSaveMeaning,
  onSaveExample,
  onRemove,
}: {
  word: WordbookWord;
  today: string;
  onChangeColor: (color: WordbookColor) => void;
  onChangeImportant: (important: boolean) => void;
  onSaveMeaning: (meaning: string) => Promise<boolean>;
  onSaveExample: (draft: ExampleDraft) => Promise<boolean>;
  onRemove: () => void;
}) {
  const [editingMeaning, setEditingMeaning] = useState(false);
  const [meaningDraft, setMeaningDraft] = useState("");
  const [editingExample, setEditingExample] = useState(false);
  const [exampleDraft, setExampleDraft] = useState<ExampleDraft>({ en: "", answer: "", ja: "" });

  return (
    <li className="rounded-lg bg-white border border-slate-200 p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1">
            <ImportantStar value={word.important === true} onChange={onChangeImportant} />
            <p className="font-semibold flex items-center gap-2">
              {word.word}
              <PronounceButton word={word.word} />
              {word.level != null && LEVEL_LABELS[word.level] && (
                <span className="text-xs font-normal text-slate-500">{LEVEL_LABELS[word.level]}</span>
              )}
            </p>
          </div>
          {editingMeaning ? (
            <div className="flex gap-2 mt-2">
              <input
                aria-label="訳"
                value={meaningDraft}
                onChange={(e) => setMeaningDraft(e.target.value)}
                className="flex-1 border border-slate-300 rounded px-3 py-1 text-sm"
              />
              <button
                onClick={async () => {
                  if (await onSaveMeaning(meaningDraft)) setEditingMeaning(false);
                }}
                className="text-sm text-[#2463a8] hover:underline"
              >
                保存
              </button>
              <button onClick={() => setEditingMeaning(false)} className="text-sm text-slate-500 hover:underline">
                キャンセル
              </button>
            </div>
          ) : (
            <p className="text-sm text-slate-700">
              {word.meaningJa ?? <span className="text-slate-400">{translationNote(word)}</span>}
            </p>
          )}
          <SenseList senses={word.senses} className="mt-1" />
          {editingExample ? (
            <div className="mt-2 space-y-2">
              <input
                aria-label="例文(英語)"
                value={exampleDraft.en}
                onChange={(e) => setExampleDraft({ ...exampleDraft, en: e.target.value })}
                className="w-full border border-slate-300 rounded px-3 py-1 text-sm"
              />
              <input
                aria-label="空欄にする語"
                value={exampleDraft.answer}
                onChange={(e) => setExampleDraft({ ...exampleDraft, answer: e.target.value })}
                placeholder="例文の中で空欄にする語(変化形でもよい)"
                className="w-full border border-slate-300 rounded px-3 py-1 text-sm"
              />
              <input
                aria-label="例文の訳"
                value={exampleDraft.ja}
                onChange={(e) => setExampleDraft({ ...exampleDraft, ja: e.target.value })}
                placeholder="例文の訳(空なら翌日に自動で調べます)"
                className="w-full border border-slate-300 rounded px-3 py-1 text-sm"
              />
              <div className="flex gap-3 text-sm">
                <button
                  onClick={async () => {
                    if (await onSaveExample(exampleDraft)) setEditingExample(false);
                  }}
                  className="text-[#2463a8] hover:underline"
                >
                  保存
                </button>
                <button onClick={() => setEditingExample(false)} className="text-slate-500 hover:underline">
                  キャンセル
                </button>
              </div>
            </div>
          ) : (
            word.exampleEn && (
              <div className="text-sm text-slate-500 mt-1 flex items-start gap-2">
                <p className="flex-1">
                  {word.exampleEn}
                  {word.exampleJa && <span className="block text-slate-400">{word.exampleJa}</span>}
                </p>
                <PronounceButton word={word.exampleEn} label="例文を再生" />
              </div>
            )
          )}
          {word.meaningJa && translationNote(word) && (
            <p className="text-xs text-slate-400 mt-1">{translationNote(word)}</p>
          )}
          <p className="text-xs text-slate-400 mt-2">
            {word.timesAsked === 0
              ? "まだ出していません"
              : `出題 ${word.timesAsked}回・正解 ${word.timesCorrect}回・次の復習 ${dueLabel(word.nextDueDate, today)}`}
          </p>
        </div>
        <div className="flex flex-col items-end gap-2">
          <ColorButtons value={word.color} onChange={onChangeColor} />
          <div className="flex gap-3 text-sm">
            <button
              onClick={() => {
                setEditingMeaning(true);
                setMeaningDraft(word.meaningJa ?? "");
              }}
              className="text-slate-600 hover:underline"
            >
              訳を直す
            </button>
            <button
              onClick={() => {
                setEditingExample(true);
                setExampleDraft({
                  en: word.exampleEn ?? "",
                  answer: word.exampleAnswer ?? word.word,
                  ja: word.exampleJa ?? "",
                });
              }}
              className="text-slate-600 hover:underline"
            >
              例文を直す
            </button>
            <button onClick={onRemove} className="text-[#c0392b] hover:underline">
              削除
            </button>
          </div>
        </div>
      </div>
    </li>
  );
}
