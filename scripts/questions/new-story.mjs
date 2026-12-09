// 物語(読書)を、テキストから questions/stories/story-NNN.json に書き出す。
//
// 使い方: node scripts/questions/new-story.mjs <入力.txt> [--dry]
//
// 入力の書き方(# で始まる行と空行は無視):
//   title: The Selfish Giant
//   titleJa: わがままな大男
//   author: Oscar Wilde
//   year: 1888
//   genre: fable            (drama / fable / mystery / horror / adventure / fantasy / twist)
//   == part 1                (話。1 から連番。省略すると上から順に 1, 2, …)
//   P: 英文の段落
//   J: その日本語訳           (P の次の行。段落ごとに必ず1つ)
//   Q: 問い | 正解の選択肢 | 誤答 | 誤答 | 誤答 | 日本語の解説   (1話に3問。正解を必ず先頭に書く)
//
// 正解の記号は、書き出すときに A〜D へ自動で散らす(解説では記号を使わず、本文の語句で指す)。
// 検査: 語数(450〜1000)・段落数(4〜10)・設問3問・選択肢の重複・日本語/英語の混入・ジャンル・
// 正解が単独で一番長い/一番短い設問の割合(各6割まで)。--dry は検査だけして書き出さない。
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const DIR = path.join(ROOT, "backend/src/main/resources/questions/stories");
const GENRES = ["drama", "fable", "mystery", "horror", "adventure", "fantasy", "twist"];
const JAPANESE = /[぀-ヿ一-鿿]/;

const args = process.argv.slice(2);
const dry = args.includes("--dry");
const input = args.find((a) => !a.startsWith("--"));
if (!input) {
  console.error("使い方: node scripts/questions/new-story.mjs <入力.txt> [--dry]");
  process.exit(2);
}

const errors = [];
const warnings = [];
const fail = (m) => errors.push(m);

// --- 読み込み ---
const head = {};
const parts = [];
let part = null;
let pendingEn = null;
const lines = fs.readFileSync(input, "utf8").replace(/\r/g, "").split("\n");
lines.forEach((raw, i) => {
  const line = raw.trim();
  const at = `${i + 1}行目`;
  if (!line || line.startsWith("#")) return;
  let m;
  if ((m = /^==\s*part\s*(\d+)?/i.exec(line))) {
    if (pendingEn !== null) fail(`${at}: 直前の段落に日本語訳(J:)がありません`);
    pendingEn = null;
    part = { no: m[1] ? Number(m[1]) : parts.length + 1, paragraphs: [], questions: [] };
    parts.push(part);
  } else if ((m = /^(title|titleJa|author|year|genre):\s*(.+)$/.exec(line))) {
    head[m[1]] = m[2].trim();
  } else if (line.startsWith("P:")) {
    if (!part) {
      part = { no: parts.length + 1, paragraphs: [], questions: [] };
      parts.push(part);
    }
    if (pendingEn !== null) fail(`${at}: 直前の段落に日本語訳(J:)がありません`);
    pendingEn = line.slice(2).trim();
  } else if (line.startsWith("J:")) {
    if (pendingEn === null) return fail(`${at}: J: の前に P: がありません`);
    part.paragraphs.push({ en: pendingEn, ja: line.slice(2).trim() });
    pendingEn = null;
  } else if (line.startsWith("Q:")) {
    if (!part) return fail(`${at}: 話の前に Q: があります`);
    const cols = line.slice(2).split(" | ").map((s) => s.trim());
    if (cols.length !== 6) return fail(`${at}: Q: は「問い | 正解 | 誤答 | 誤答 | 誤答 | 解説」の6列です(${cols.length}列)`);
    part.questions.push({ question: cols[0], correct: cols[1], wrong: cols.slice(2, 5), explanation: cols[5], at });
  } else {
    fail(`${at}: 行の先頭が P: / J: / Q: / == part / title: などではありません`);
  }
});
if (pendingEn !== null) fail("最後の段落に日本語訳(J:)がありません");

// --- 検査 ---
for (const k of ["title", "titleJa", "author", "genre"]) if (!head[k]) fail(`${k}: が必要です`);
if (head.genre && !GENRES.includes(head.genre)) fail(`genre は ${GENRES.join(" / ")} のどれかです(${head.genre})`);
if (head.titleJa && !JAPANESE.test(head.titleJa)) fail("titleJa に日本語がありません");
const year = head.year ? Number(head.year) : null;
if (head.year && !Number.isInteger(year)) fail("year は数字です");
if (year !== null && year > 1929) fail(`year ${year}: 米国で 1929 年以前の発表の作品だけを使います`);
if (parts.length === 0) fail("話(P:)がありません");

const existing = fs.readdirSync(DIR).filter((f) => /^story-\d+\.json$/.test(f)).sort();
const known = existing.map((f) => JSON.parse(fs.readFileSync(path.join(DIR, f), "utf8")));
if (known.some((s) => s.title.toLowerCase() === (head.title ?? "").toLowerCase())) fail(`題名「${head.title}」は既にあります`);

const words = (t) => t.trim().split(/\s+/).length;
parts.forEach((p, idx) => {
  const where = `第${p.no}話`;
  if (p.no !== idx + 1) fail(`${where}: 話は 1 から連番です`);
  const total = p.paragraphs.reduce((n, x) => n + words(x.en), 0);
  if (total < 450 || total > 1000) fail(`${where}: 語数 ${total}(450〜1000。目安は 600〜800)`);
  else if (total < 600 || total > 800) warnings.push(`${where}: 語数 ${total}(目安は 600〜800)`);
  if (p.paragraphs.length < 4 || p.paragraphs.length > 10) fail(`${where}: 段落数 ${p.paragraphs.length}(4〜10。目安は 5〜8)`);
  p.paragraphs.forEach((x, k) => {
    if (JAPANESE.test(x.en)) fail(`${where} 段落${k + 1}: 英文に日本語が混ざっています`);
    if (!JAPANESE.test(x.ja)) fail(`${where} 段落${k + 1}: 日本語訳に日本語がありません`);
  });
  if (p.questions.length !== 3) fail(`${where}: 設問は3問です(${p.questions.length})`);
  p.questions.forEach((q) => {
    const choices = [q.correct, ...q.wrong];
    if (new Set(choices.map((c) => c.toLowerCase())).size !== 4 || choices.some((c) => !c)) fail(`${q.at}: 選択肢は重複のない4つです`);
    if (!JAPANESE.test(q.explanation)) fail(`${q.at}: 解説は日本語で書きます`);
    if (/(?<![A-Za-z'’])\(?[A-D]\)?(?![A-Za-z'’.])/.test(q.explanation.replace(/[「」『』]/g, " "))) {
      warnings.push(`${q.at}: 解説に選択肢の記号らしい文字があります(並べ替えでずれるので、語句で指してください)`);
    }
  });
});

// --- 記号の割り当て(物語ごとに A〜D を均等に。物語の番号で開始位置をずらし、全体も偏らせない) ---
const nextNo = Math.max(0, ...known.map((s) => Number(/\d+/.exec(s.id)[0]))) + 1;
const id = "st" + String(nextNo).padStart(3, "0");
const allQuestions = parts.flatMap((p) => p.questions);
// 4問ごとに A〜D が1回ずつ出る並びを、物語の番号で別の順にして、同じ記号が続かないようにする
const perm = [[1, 3, 0, 2], [2, 0, 3, 1], [3, 1, 2, 0], [0, 2, 1, 3]][nextNo % 4];
allQuestions.forEach((q, i) => {
  const pos = perm[i % 4];
  const choices = [...q.wrong];
  choices.splice(pos, 0, q.correct);
  q.choices = choices;
  q.answer = "ABCD"[pos];
});

let uniquelyLongest = 0, uniquelyShortest = 0;
for (const q of allQuestions) {
  const lens = q.choices.map((c) => c.length);
  const a = "ABCD".indexOf(q.answer);
  if (lens[a] === Math.max(...lens) && lens.filter((l) => l === lens[a]).length === 1) uniquelyLongest++;
  if (lens[a] === Math.min(...lens)) uniquelyShortest++;
}
const pct = (n) => Math.round((n * 100) / Math.max(1, allQuestions.length));
if (pct(uniquelyLongest) > 60 || pct(uniquelyShortest) > 60) {
  allQuestions.forEach((q) => {
    const lens = q.choices.map((c) => c.length);
    const mark = "ABCD".indexOf(q.answer);
    const tag = lens[mark] === Math.max(...lens) && lens.filter((l) => l === lens[mark]).length === 1 ? "最長" : lens[mark] === Math.min(...lens) ? "最短" : "";
    if (tag) console.warn(`  ${q.at} 正解が${tag}: 長さ(正解=${q.correct.length}) ${lens.join("/")} 「${q.correct.slice(0, 40)}…」`);
  });
}
if (pct(uniquelyLongest) > 60) fail(`正解が単独で一番長い設問が ${pct(uniquelyLongest)}%(6割まで)。誤答を詳しく、または正解を短くしてください`);
if (pct(uniquelyShortest) > 60) fail(`正解が一番短い設問が ${pct(uniquelyShortest)}%(6割まで)`);

for (const w of warnings) console.warn("注意 " + w);
if (errors.length > 0) {
  for (const e of errors) console.error("エラー " + e);
  process.exit(1);
}

const story = {
  id,
  title: head.title,
  titleJa: head.titleJa,
  author: head.author,
  year,
  genre: head.genre,
  parts: parts.map((p) => ({
    no: p.no,
    paragraphs: p.paragraphs,
    questions: p.questions.map((q) => ({ question: q.question, choices: q.choices, answer: q.answer, explanation: q.explanation })),
  })),
};
const summary = `${id} 「${head.title}」 ${parts.length}話 ${parts.map((p) => p.paragraphs.reduce((n, x) => n + words(x.en), 0)).join("/")}語 正解 ${["A", "B", "C", "D"].map((l) => allQuestions.filter((q) => q.answer === l).length).join("/")} 最長${pct(uniquelyLongest)}% 最短${pct(uniquelyShortest)}%`;
if (dry) {
  console.log("検査のみ: " + summary);
} else {
  const file = path.join(DIR, `story-${String(nextNo).padStart(3, "0")}.json`);
  fs.writeFileSync(file, JSON.stringify(story, null, 2) + "\n");
  console.log(`${path.relative(ROOT, file)} に書き出しました: ${summary}`);
}
