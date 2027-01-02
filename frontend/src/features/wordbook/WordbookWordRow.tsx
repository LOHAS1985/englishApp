import { useState } from "react";
import type { WordbookColor, WordbookWord } from "../../api/client";
import ColorButtons from "./ColorButtons";
import ImportantStar from "./ImportantStar";
import HighlightedExample from "./HighlightedExample";
import LevelBadge from "./LevelBadge";
import PronounceButton from "./PronounceButton";
import { AccuracyBar, ExampleBox } from "./RowDetail";
import Ipa from "../dictionary/Ipa";
import SenseList from "./SenseList";
import { LEVEL_LABELS } from "./wordbookRules";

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
  onChangeColor,
  onChangeImportant,
  onSaveMeaning,
  onSaveExample,
  onRemove,
}: {
  word: WordbookWord;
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
  /** 例文や修正の欄は、行を押して開く */
  const [open, setOpen] = useState(false);

  return (
    <li className="rounded-lg bg-white border border-slate-200 px-3 py-2">
      <div className="flex items-center gap-2">
        <ImportantStar value={word.important === true} onChange={onChangeImportant} />
        {/* 行を押しても開く。キーボードと読み上げには「詳細」のボタンがある */}
        <div className="min-w-0 flex-1 cursor-pointer" onClick={() => setOpen((v) => !v)}>
          <div className="flex flex-wrap items-center gap-x-2">
            <p className="font-semibold">{word.word}</p>
            <Ipa word={word.word} />
            {word.level != null && LEVEL_LABELS[word.level] && <LevelBadge label={LEVEL_LABELS[word.level]} />}
            <PronounceButton word={word.word} />
            <button
              type="button"
              aria-expanded={open}
              aria-label={`「${word.word}」の詳細`}
              onClick={(e) => {
                e.stopPropagation();
                setOpen((v) => !v);
              }}
              className="px-1 text-slate-500"
            >
              {open ? "▴" : "▾"}
            </button>
          </div>
          <p className="text-sm text-slate-700">
            {word.meaningJa ?? <span className="text-slate-400">{translationNote(word)}</span>}
          </p>
        </div>
        <ColorButtons value={word.color} onChange={onChangeColor} small />
      </div>
      {open && (
        <div className="mt-2 border-t border-slate-200 pt-2">
          {editingMeaning && (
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
              <ExampleBox text={word.exampleEn}>
                <HighlightedExample
                  text={word.exampleEn}
                  word={word.exampleAnswer}
                  className="text-base text-slate-800"
                />
                {word.exampleJa && <p className="mt-1 text-sm text-slate-500">{word.exampleJa}</p>}
              </ExampleBox>
            )
          )}
          {word.meaningJa && translationNote(word) && (
            <p className="text-xs text-slate-400 mt-1">{translationNote(word)}</p>
          )}
          <AccuracyBar asked={word.timesAsked} correct={word.timesCorrect} />
          <div className="mt-3 flex items-center gap-2 border-t border-slate-200 pt-2 text-sm">
            <button
              onClick={() => {
                setEditingMeaning(true);
                setMeaningDraft(word.meaningJa ?? "");
              }}
              className="rounded border border-slate-300 px-3 py-1 text-slate-700 hover:bg-slate-100"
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
              className="rounded border border-slate-300 px-3 py-1 text-slate-700 hover:bg-slate-100"
            >
              例文を直す
            </button>
            <button onClick={onRemove} className="ml-auto text-[#c0392b] hover:underline">
              削除
            </button>
          </div>
        </div>
      )}
    </li>
  );
}
