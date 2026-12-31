import { execSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import type { Connect, Plugin } from "vite";
import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

/**
 * ビルドした時点のコミット(短いハッシュ)と、その日時。画面の版としてヘッダーに出す(src/shared/buildInfo.ts)。
 * git が使えないとき(CI の一部など)は GITHUB_SHA を使い、日時は空にする。
 */
function readBuildInfo(): { commit: string; date: string } {
  try {
    const [commit = "unknown", date = ""] = execSync("git log -1 --format=%h%n%cI", { encoding: "utf8" })
      .trim()
      .split("\n");
    return { commit, date };
  } catch {
    return { commit: process.env.GITHUB_SHA?.slice(0, 7) ?? "unknown", date: "" };
  }
}

const build = readBuildInfo();

/**
 * 最後に backend/ を変えたコミット(短いハッシュ)。Render はバックエンドに関係する変更のときだけデプロイするので、
 * 画面だけを変えたコミットでは、サーバーはこのコミットのままになる。画面の「サーバーが別の版です」は、
 * サーバーの commit がこれか HEAD のどちらかと同じなら出さない(BuildVersion)。
 * 履歴が浅い clone(CI の既定)では見つからないことがあるので、画面のデプロイは全履歴を取る(frontend-ci-cd.yml)
 */
function readBackendCommit(): string {
  try {
    return execSync("git log -1 --format=%h -- ../backend", { encoding: "utf8" }).trim() || "unknown";
  } catch {
    return "unknown";
  }
}
/** 版の番号(1.2.0 など)。正は package.json の version。変えるときの決まりは CLAUDE.md「バージョン番号」 */
const version = JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf-8")).version as string;

/**
 * 同梱の問題集(src/generated)の問題数。ホームのカードの要約に使う(shared/questionCounts.ts)。
 * 文法・語彙・イディオムは件数、読解・リスニングは形式ごとの設問の数。ホームで問題集を読み込まずに済むよう、ビルドの時点で数えて埋め込む
 */
function readQuestionCounts() {
  const dir = new URL("./src/generated/", import.meta.url);
  const read = (path: string) => JSON.parse(readFileSync(new URL(path, dir), "utf-8")) as unknown[];
  // 形式ごとに、設問の数(questions)かセットの数(sets)を数える
  const byType = (feature: "listening" | "reading", what: "questions" | "sets") =>
    Object.fromEntries(
      readdirSync(new URL(`questions/${feature}/`, dir))
        .filter((f) => f.endsWith(".json"))
        .map((f) => [
          f.replace(/\.json$/, ""),
          // TOEIC Part 2 は画面で1問ずつ出すので、セットの数は設問の数と同じ
          what === "sets" && f !== "toeic-part2.json"
            ? read(`questions/${feature}/${f}`).length
            : (read(`questions/${feature}/${f}`) as { questions: unknown[] }[]).reduce((n, set) => n + set.questions.length, 0),
        ]),
    );
  return {
    grammar: read("questions/grammar.json").length,
    vocab: read("questions/vocab.json").length,
    idioms: read("idioms.json").length,
    listening: byType("listening", "questions"),
    reading: byType("reading", "questions"),
    listeningSets: byType("listening", "sets"),
    readingSets: byType("reading", "sets"),
  };
}

/**
 * 辞書で先に出す、単語帳の同梱語の意味(virtual:wordbook-meanings)。
 * 問題集(backend)を直に読むので、語を足しても書き出し直さずに反映される
 */
function wordbookMeanings(): Plugin {
  const id = "virtual:wordbook-meanings";
  const dir = new URL("../backend/src/main/resources/questions/wordbook/", import.meta.url);
  return {
    name: "wordbook-meanings",
    resolveId: (source) => (source === id ? `\0${id}` : undefined),
    load(resolved) {
      if (resolved !== `\0${id}`) return;
      const words = readdirSync(dir)
        .filter((f) => f.endsWith(".json"))
        .flatMap((f) => {
          const path = new URL(f, dir);
          this.addWatchFile(path.pathname);
          return JSON.parse(readFileSync(path, "utf-8")) as { word: string; meaningJa: string; senses?: unknown }[];
        });
      const meanings = Object.fromEntries(
        words.map((w) => [w.word.toLowerCase(), { meaningJa: w.meaningJa, senses: w.senses }]),
      );
      return `export default JSON.parse(${JSON.stringify(JSON.stringify(meanings))});`;
    },
  };
}

/**
 * React Router は basename 付きの URL の末尾の「/」を落とす(タブを押すと /englishApp?tab=week になる)。
 * GitHub Pages は /englishApp を /englishApp/ に直すが、開発サーバー・プレビューは直さず、再読み込みで開けなくなる。
 * 同じ動きになるよう、末尾の「/」が無いときは付けて(クエリは保つ)リダイレクトする
 */
function redirectBaseWithoutSlash(): Plugin {
  const middleware: Connect.NextHandleFunction = (req, res, next) => {
    const url = req.url ?? "";
    if (url === "/englishApp" || url.startsWith("/englishApp?")) {
      res.statusCode = 302;
      res.setHeader("Location", "/englishApp/" + url.slice("/englishApp".length));
      res.end();
      return;
    }
    next();
  };
  return {
    name: "redirect-base-without-slash",
    configureServer: (server) => void server.middlewares.use(middleware),
    configurePreviewServer: (server) => void server.middlewares.use(middleware),
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), redirectBaseWithoutSlash(), wordbookMeanings()],
  base: "/englishApp/",
  define: {
    __APP_VERSION__: JSON.stringify(version),
    __APP_COMMIT__: JSON.stringify(build.commit),
    __APP_BACKEND_COMMIT__: JSON.stringify(readBackendCommit()),
    __APP_COMMIT_DATE__: JSON.stringify(build.date),
    __QUESTION_COUNTS__: JSON.stringify(readQuestionCounts()),
  },
  build: {
    // 同梱の問題集(src/generated/questions/*.json)は機能ごとの別チャンクで、開いた機能の分だけ読み込む。
    // 読解は約1MB(gzip 後 350KB 程度)になるが、ハッシュ付きでキャッシュされるので許容する
    chunkSizeWarningLimit: 1200,
  },
  test: {
    // e2e/ は Playwright のテスト。Vitest では動かさない(画面のテストは各ファイルの先頭で jsdom を指定する)
    include: ["src/**/*.test.{ts,tsx}"],
  },
});
