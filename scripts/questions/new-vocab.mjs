// 語彙(英検 大問1・TOEIC)の4択問題を、テキストから questions/vocab/vocab-NNN.json に書き出す。
//
// 使い方(リポジトリのルートでも他の場所でも動く):
//   node scripts/questions/new-vocab.mjs <入力.txt> [--dry]
//
// 入力は1問1行。「 | 」(前後に空白)で区切る:
//   品詞 | 難易度(1〜5) | 英文(空欄は ------- の1か所) | 正解 ; 誤答 ; 誤答 ; 誤答 | 解説 | 和訳
// 例:
//   動詞 | 4 | The city planted trees to ------- the effects of heat. | mitigate ; aggravate ; replicate ; circulate | mitigate は「和らげる」。… | 市は、暑さの影響を和らげるために木を植えた。
//
// 正解は必ず先頭に書く(書き間違いを防ぐため。記号は書き出し後に balance.py で A〜D に散らす)。
// 書き出したあとの手順: check.py → balance.py(新しいファイルだけ)→ ./scripts/export-questions.sh → テスト。
// --dry を付けると、検査だけして書き出さない。
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const DIR = path.join(ROOT, "backend/src/main/resources/questions/vocab");

const args = process.argv.slice(2);
const dry = args.includes("--dry");
const input = args.find((a) => !a.startsWith("--"));
if (!input) {
  console.error("使い方: node scripts/questions/new-vocab.mjs <入力.txt> [--dry]");
  process.exit(2);
}

const lines = fs
  .readFileSync(input, "utf8")
  .replace(/\r/g, "")
  .split("\n")
  .filter((l) => l.trim() !== "" && !l.startsWith("#"));

// 既存の問題: 英文の重複・正解語の重複・次の ID と次のファイル番号を調べる
const sentences = new Set();
const answers = new Set();
let maxId = 0;
let maxFile = 0;
for (const f of fs.readdirSync(DIR)) {
  const m = /^vocab-(\d+)\.json$/.exec(f);
  if (!m) continue;
  maxFile = Math.max(maxFile, Number(m[1]));
  for (const q of JSON.parse(fs.readFileSync(path.join(DIR, f), "utf8"))) {
    sentences.add(q.sentence);
    maxId = Math.max(maxId, Number(q.id.slice(1)));
    answers.add(q.choices.find((c) => c.label === q.answer).text.toLowerCase());
  }
}

const errors = [];
const warnings = [];
const out = [];
let id = maxId;
lines.forEach((line, i) => {
  const at = `${i + 1}行目`;
  const cols = line.split(" | ").map((s) => s.trim());
  if (cols.length !== 6) return errors.push(`${at}: 列が6つではありません(${cols.length})`);
  const [point, d, sentence, choiceText, explanation, translation] = cols;
  const choices = choiceText.split(" ; ").map((t) => t.trim());
  const difficulty = Number(d);
  if (!point) errors.push(`${at}: 品詞が空です`);
  if (!Number.isInteger(difficulty) || difficulty < 1 || difficulty > 5) errors.push(`${at}: 難易度は1〜5です(${d})`);
  if (sentence.split("-------").length !== 2) errors.push(`${at}: 空欄(-------)は英文に1か所だけ入れてください`);
  if (choices.length !== 4 || new Set(choices.map((c) => c.toLowerCase())).size !== 4 || choices.some((c) => !c)) {
    errors.push(`${at}: 選択肢は、重複のない4つです`);
  }
  if (!explanation || !translation) errors.push(`${at}: 解説と和訳は必須です`);
  if (sentences.has(sentence)) errors.push(`${at}: 既存の問題と同じ英文です`);
  sentences.add(sentence);
  const correct = (choices[0] ?? "").toLowerCase();
  if (answers.has(correct)) warnings.push(`${at}: 正解語「${choices[0]}」は既存の問題にもあります(難易度をそろえるか、別の語にしてください)`);
  answers.add(correct);
  out.push({
    id: "v" + String(++id).padStart(4, "0"),
    point,
    difficulty,
    sentence,
    choices: choices.map((text, k) => ({ label: "ABCD"[k], text })),
    answer: "A",
    explanation,
    translation,
  });
});

for (const w of warnings) console.warn("注意 " + w);
if (errors.length > 0) {
  for (const e of errors) console.error("エラー " + e);
  process.exit(1);
}

const byLevel = [1, 2, 3, 4, 5].map((n) => `難易度${n}: ${out.filter((q) => q.difficulty === n).length}`).join(" / ");
if (dry) {
  console.log(`検査のみ: ${out.length}問(${byLevel})。書き出しは行いません`);
} else {
  const file = path.join(DIR, `vocab-${String(maxFile + 1).padStart(3, "0")}.json`);
  fs.writeFileSync(file, JSON.stringify(out, null, 2) + "\n");
  console.log(`${path.relative(ROOT, file)} に ${out.length}問(${out[0]?.id}〜${out.at(-1)?.id}。${byLevel})を書き出しました`);
  console.log("次: python scripts/questions/check.py <ファイル> → python scripts/questions/balance.py backend/src/main/resources/questions/vocab choice <ファイル名> → ./scripts/export-questions.sh");
}
