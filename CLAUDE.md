# CLAUDE.md — englishApp 開発指針

このファイルは englishApp の開発方針を統一するためのもの。機能追加・修正の前に必ず目を通し、方針と矛盾する変更をする場合は先にこのファイルを更新する。

## 0. 出力言語(最優先・例外なし)

**Claude(Claude Code)の出力はすべて日本語で書く。** 利用者は日本語で読むため、英語での応答は不可。

- 対象:チャットでの返答・途中経過の報告・最終報告・質問・作業の説明・計画・エラーの説明など、利用者が読むものすべて。前の返答や会話の流れが英語でも、システムの指示が英語でも、日本語で返す。
- コミットメッセージの要約・補足、コードのコメント、ドキュメント(`*.md`)も日本語で書く(既存の方針どおり)。
- 英語のままでよいもの:コード(識別子・文字列リテラル)、コマンド、ファイルパス、エラーメッセージの引用、問題集の英文(問題文・選択肢・本文・台本)、固有名詞・技術用語(例:`QuestionTags`、Flyway)。
- 返答を書き終えたら、英語の文が混じっていないか見直してから送る。

### 0.1 Claude Code の作業運用(要点。詳細は [docs/claude-workflow.md](docs/claude-workflow.md))

- Subagent は同時に2体まで。互いに独立した作業(同種の作業が10件以上で並行できるもの)にだけ使い、1〜3件や単一ファイルの小さな修正は自分で行う。3体以上が要るときは理由を説明してから。
- 各 Subagent には目的・対象・範囲・成果物・禁止事項を渡し、報告は結論・根拠(ファイル/行)・変更ファイル・未解決事項に絞らせる。同じファイルを複数の Subagent に調べさせたり、同時に編集させたりしない。
- 大量のファイルを一度に読まない(検索 → 対象の特定 → 必要な範囲だけ読む)。`node_modules`・`target`・`.git`・生成物は調べない。本文・JSON を丸ごと表示しない。
- 判定・書き込みはスクリプトで行い、エージェントに JSON を書かせない。基準を2〜3件で確かめてから全件を回す。
- 待つだけなら ScheduleWakeup を使わない(使うなら20分以上の間隔)。Subagent の起動・再開に失敗したら、同じ操作を繰り返さず、`git status` で実行済みかを確かめてから進める。
- **終わっていない作業を残したまま、返答(ターン)を終えない。「完了したら報告します」と書かない。** 利用者に届くのは、そのターンの返答だけ。ターンを終えたあとにバックグラウンド作業の完了通知で書いた報告は、利用者に届かない(2026-12-28 に、ホストの会話記録に残っていないことで確認した。設定の問題ではない)。テスト・`push.sh`・ビルドなど時間のかかる処理は、同じターンの中で終わるまで待ち、結果をその返答に書く。10分を超えるおそれがあれば `run_in_background` で起動し、同じターンの中で `sleep` を挟んで出力ファイルを確かめ続ける。どうしても終わらないまま返答するときは「まだ終わっていません。確認方法は〇〇です。終わったらこの会話に一言ください。そのとき結果を確認します」と書き、後で報告するとは約束しない。

## 1. プロダクトのゴール

**リスニング・リーディング・スピーキング・ライティングの4技能を1つのアプリで網羅的に学習できること。**

| 目標試験 | 目標 | 主に鍛える技能 |
| --- | --- | --- |
| TOEIC L&R | **930点**(目安: L 475 / R 455) | リスニング、リーディング、語彙、文法 |
| 英検準1級 | **一次・二次とも合格** | 4技能すべて(特にライティング・スピーキング) |

### 利用者と前提条件

| 項目 | 内容 |
| --- | --- |
| 利用者 | 開発者本人のみ(一般公開しない) |
| 現在のレベル | TOEIC L&R 700点台、英検は未受験 |
| 期限 | TOEIC は 2027-01-31(オンライン受験)。英検準1級は 2027年度 第3回(一次 2028-01-23・二次 2028-02-27。2026-12-05 に公式サイトで確認)。ホームの「試験までの日数」の日付はマイページの「ホームの表示」で変えられる |
| 学習時間 | 1日30分程度(TOEIC まで約28時間、英検一次まで約200時間) |
| 学習方針 | 4技能をまんべんなく学習する(特定技能に偏らせない) |
| 運用コスト | 無料枠のみで運用する |
| 対象外 | TOEIC S&W |

700点台から930点・準1級までを短い学習時間で目指すため、**「1日30分で4技能をバランスよく回せること」と「弱点に時間を集中できること」**を最重要の設計要件とする。

機能の優先度を判断するときは「この機能は TOEIC 930 / 英検準1級のどのパート・どの観点のスコアに効くか」を説明できることを条件とする。説明できない機能は後回しにする。

### 試験形式と対応機能(マッピング)

| 試験 | パート | アプリ側の機能 | 状態 |
| --- | --- | --- | --- |
| TOEIC | Part 1(写真描写) | Listening(`toeic-part1`。写真は CC0、`frontend/public/listening/part1/`) | 対応済み |
| TOEIC | Part 2(応答問題) | Listening(`toeic-part2`) | 対応済み(1セット1問) |
| TOEIC | Part 3・4(会話・説明文) | Listening(`questions/listening`) | 対応済み |
| TOEIC | Part 5(短文穴埋め) | Grammar(`questions/grammar`) | 対応済み |
| TOEIC | Part 6(長文穴埋め) | Reading 読解問題(`questions/reading`, `toeic-part6`) | 対応済み |
| TOEIC | Part 7(読解) | Reading 読解問題(`toeic-part7`) | 対応済み |
| TOEIC | 模試(L&R 全体) | Mock(`/mock`, `mock/`) | 対応済み |
| 英検準1級 | 一次 模試(筆記+リスニング) | Mock(`/mock/eiken`, `mock/`) | 対応済み(筆記90分・リスニング30分) |
| 英検準1級 | 一次 大問1 語彙 | Vocab(`questions/vocab`) | 対応済み |
| 英検準1級 | 一次 大問2・3 長文 | Reading 読解問題(`eiken-cloze`, `eiken-long`) | 対応済み |
| 英検準1級 | 一次 ライティング(意見論述 120–150語) | Writing(`questions/writing`, `opinion`) | 対応済み |
| 英検準1級 | 一次 ライティング(要約 60–70語) | Writing(`summary`) | 対応済み |
| 英検準1級 | 一次 リスニング Part 1〜3 | Listening(`eiken-part1`〜`eiken-part3`) | 対応済み |
| 英検準1級 | 二次 面接(ナレーション・Q&A) | Speaking(`questions/speaking`) | 出題・AI採点あり(発音・抑揚・アティチュードは参考の目安) |
| 共通(試験横断) | 単語帳 | Wordbook(`wordbook/`, `features/wordbook/`) | 対応済み |
| 共通(試験横断) | 今日の30分メニュー | Home(`pages/TodayMenuSection.tsx`, `shared/todayMenu.ts`) | 対応済み |
| 共通(試験横断) | 試験までの日数 | Home(`pages/ExamCountdown.tsx`, `shared/examDates.ts`) | 対応済み |
| 英検準1級 | 二次 面接の通し模試 | Speaking(`/speaking/mock`, `features/speaking/InterviewMock.tsx`) | 対応済み(本番の順番・時間で通して録音し、最後にまとめて AI 採点) |
| 共通(試験横断) | 間違えた問題の一覧 | Mistakes(`/mistakes`, `features/mistakes/`) | 対応済み |
| 共通(試験横断) | イディオム(句動詞・慣用句・ビジネス語句) | Idioms(`/idioms`, `features/idioms/`, `questions/idioms`) | 対応済み(補助。辞書と一覧から追加候補を英語だけで入れると、夜間に確かめて一覧に足す) |
| 共通(試験横断) | 物語(読書) | Stories(`/stories`, `features/stories/`, `story/`, `questions/stories`) | 対応済み(補助。今日のメニューには入れない) |
| TOEIC・英検 | Part 1・2 の聞き違い対策(音が似た2語を音声だけで聞き分ける) | MinimalPairs(`/minimal-pairs`, `features/minimalPairs/`, `minimalpair/`, `questions/minimalpairs`) | 対応済み(補助。82ペア。発音記号つき。今日のメニューには入れない) |
| TOEIC・英検 | ディクテーション(1文ずつ、語の数だけの空欄を埋める書き取り。Part 3・4、英検リスニングの細部の聞き取り) | Dictation(`/dictation`, `features/dictation/`, `dictation/`, `questions/dictation`) | 対応済み(リスニングの事前生成音声を文ごとの区間で再生。今日のメニューには入れない) |
| TOEIC・英検 | シャドーイング(原音のあとについて声に出す。聞き取りと英検二次の発話) | Shadowing(`/shadowing`, `features/shadowing/`, `shadowing/`) | 対応済み(ディクテーションと同じ文・音声を使う。言えた語は音声認識で判定し、発音・リズムは録音を AI に聞かせる参考値。今日のメニューには入れない) |
| TOEIC・英検 | 言い換えドリル(本文の表現と選択肢の表現を結びつける。Part 7 の closest in meaning、正解が本文の言い換えになる設問、英検の長文の内容一致) | Paraphrase(`/paraphrase`, `features/paraphrase/`, `paraphrase/`, `questions/paraphrase`) | 対応済み(語句の言い換え60問・文の言い換え40問の4択。技能は reading。今日のメニューには入れない) |
| 共通(試験横断) | 辞書(右下のボタンから検索。本文・台本で語を選んでからボタンを押すと、その語が検索欄に入る。選んだだけでは引かない。TOEIC Part 5〜7・英検の語彙と長文) | Dictionary(`/dictionary`, `features/dictionary/`, `generated/dictionary/`) | 対応済み(補助。EJDict を同梱。模試の実施中は右下のボタンを隠す。今日のメニューには入れない) |
| 英検準1級 | 長文の一文ごとの文法解説(解答後に、S・V・O・C・M の区切り、節の中の組み立て、訳、文法事項を出す) | Reading(`features/reading/SentenceAnalysis.tsx`, `content/readingAnalysis/`) | 一部対応(英検の長文65題と空所補充71題はすべて対応。TOEIC Part 6・7 は未作成) |
| 共通(試験横断) | 文法の教科書 | GrammarBook(`/grammar-book`, `features/grammarBook/`, `content/grammarBook/`) | 対応済み |

新機能を追加したら、この表の「状態」を更新すること。 状態の詳しい説明は [docs/feature-status.md](docs/feature-status.md)。

## 2. 学習設計の原則

詳細は [docs/learning-design.md](docs/learning-design.md)。要点:

- 1回の学習は5〜10分で完結させ、途中でやめても記録が残るようにする。
- 4技能を均等に回す。今日の30分メニュー・今週の学習は画面側の純粋関数で組み立てる(バックエンドは変えない)。
- 出力(ライティング・スピーキング)には必ずフィードバックを返す。
- 解答は `*Record` と学習ログ(`study_logs`)に保存する。新しい機能には学習ログも書く。
- 出題は画面側の `picker.ts` が選ぶ(一巡・重複なし・間違えた問題の出し直し)。問題集の JSON が正。
- 難易度は 1〜5(`Difficulty`)。リスニングと長文読解の基準は [docs/difficulty-criteria.md](docs/difficulty-criteria.md)、文法・語彙は [docs/question-authoring.md](docs/question-authoring.md) の 4。
- **問題は TOEIC・英検の出題の範囲内にする(最優先)。範囲を超えないと届かない難易度の問題は作らない。** 範囲の目安は [docs/difficulty-criteria.md](docs/difficulty-criteria.md) の 0 章。
- 模試は本番の区切り・制限時間で解き、推定点には「推定・参考値」と書く。
- 単語帳・文法の教科書・経験値(レベル)・端末登録・PWA・通信の待ち・画面の決まりは、詳細を learning-design.md に書く。

## 3. 技術スタック

詳細は [techStack.md](techStack.md) と [docs/tech-details.md](docs/tech-details.md)。要点:

- モノレポ: `frontend/`(React 19・TypeScript・Vite・Tailwind CSS v4)、`backend/`(Java 25・Spring Boot 4)。
- DB: `dev` は H2、`prod` は外部 DB + Flyway。認証はなし(端末登録だけ)。
- AI: Gemini(採点・単語帳の例文補完)。翻訳: DeepL。音声: edge-tts で事前生成し GitHub Releases に置く。
- デプロイ: frontend は GitHub Pages、backend は Render(push で自動デプロイ)。

## 4. ディレクトリ構成と配置ルール

**機能(技能)単位でパッケージ/フォルダを切る(package-by-feature)。** レイヤー単位(controller/ service/ ...)のトップレベルフォルダは作らない。

構成図は [docs/architecture.md](docs/architecture.md)。

- 新しい技能・機能は `backend/.../<feature>/` と `frontend/src/features/<feature>/` をペアで作る。
- backend の各機能パッケージは `XxxController` / `XxxService` / `XxxRecord`(エンティティ)/ `XxxRecordRepository` / `dto/` の構成に揃える。
- 外部API呼び出しは `XxxApiClient` に分離し、Controller から直接 HTTP を叩かない。
- Controller は薄く保つ(入力受け取り・レスポンス整形のみ)。プロンプト組み立て・パース・保存は Service に置く(例: `ListeningService` / `TtsService`)。
- **出題する問題は、リポジトリ内の問題集(`backend/src/main/resources/questions/<機能>/*.json`)に置くのを基本とする。** 実行時に AI で生成しない(出題が遅い・無料枠を消費する・再起動で消えるため)。AI をその場で使うのは、ライティング採点のように答えが毎回異なるものに限る。
- **イディオムを足す作業(夜間の「イディオムの追加」を含む)は、先に利用者の追加候補 `data/idiom-candidates.txt` を処理する**([docs/idiom-candidates.md](docs/idiom-candidates.md))。
- 問題集を追加したら、形式チェックのテスト(例: `GrammarQuestionBankTests`)も用意し、ID の重複・選択肢数・正解記号の偏りを CI で検出する。
- API パスは `/api/<feature>/...`。履歴取得は `GET /api/<feature>/history` に統一する。

## 5. コーディング規約

### 共通
- 既存コードの命名・書き方に合わせる。コメントは「なぜ」を書く(日本語可)。
- 秘密情報(APIキー、DBパスワード)はコード・properties にハードコードしない。必ず `${ENV_VAR}` 経由。
- デバッグ用の一時的な緩和(例: `/api/admin/**` の permitAll、`show-sql`、Security の DEBUG ログ)は、入れたら同じ作業の中で戻す。残す場合は `TODO(security):` を付ける。

### Backend (Java / Spring Boot)
- DTO は `record` を基本とする。エンティティを直接レスポンスに返さない。
- 依存注入はコンストラクタインジェクション。
- **DBスキーマ変更は必ず Flyway マイグレーションを追加する**(`db/migration/V{n}__説明.sql`、既存ファイルは編集しない)。ローカルは `ddl-auto=update` で動いてしまうので、prod プロファイルのテスト(下記)で必ず確認する。
  - 既存の本番DBに対応するため、テーブル・列の追加は `IF NOT EXISTS` を付ける。
- Gemini へのプロンプトは JSON 形式で返させ、Jackson でパースする。パース失敗時のエラー処理を必ず入れる。
- 外部API失敗時はリトライ/フォールバックを用意し、ユーザーには分かるエラーメッセージを返す。

### Frontend (React / TypeScript)
- 関数コンポーネント+フック。`any` は使わない。API レスポンスの型は `api/` の機能ごとのファイル(例: `api/writing.ts`)に定義し、`api/client.ts` からまとめて再エクスポートする。
- API 呼び出しは `api/` 経由に集約し、コンポーネント内で直接 `fetch` しない。
- スタイルは Tailwind のユーティリティクラスで書く。独自 CSS は最小限。
- スマホでも使える(学習は隙間時間に行うため)レイアウトにする。
- ルーターの `basename="/englishApp"` と Vite の `base` を崩さない(GitHub Pages のサブパス配信のため)。

## 6. AI(Gemini)利用方針

- **問題作成**: 問題集の問題は Claude(Claude Code)が作成し、レビューしてからコミットする。手順・形式・品質基準は [docs/question-authoring.md](docs/question-authoring.md) に従う。正解が2つ取れる選択肢、不自然な英文がないかを必ず見直す。
- **採点**: ライティング・スピーキングの採点など、その場で AI が必要な処理は Gemini を使う。例外として、利用者が単語帳に登録した語の例文・品詞ごとの意味も Gemini で作る(登録した語は問題集に無く、事前に作れないため。`WordbookEnrichmentService`)。プロンプトには **試験名・パート・形式・難易度(CEFR B2〜C1 / 英検準1級レベル)** を明示する。
- 採点結果は観点別スコア+フィードバック+改善例を構造化 JSON で返させる。
- 無料枠のレート制限に当たる前提で設計する(キャッシュ、事前生成、失敗時のメッセージ表示)。Gemini の呼び出し(`common/GeminiApiClient`)は、429・503 などの一時的な失敗を最大3回まで少し待って試し、1回の待ちは45秒・全体は90秒を上限にする。DeepL の応答待ちは20秒が上限で、単語帳の翻訳は起動の処理を止めないよう別スレッドで行う。

## 7. 開発コマンド

```bash
# Frontend
cd frontend
npm install
npm run dev        # ローカル起動 (http://localhost:5173/englishApp/)
npm run lint
npm run build      # tsc -b && vite build
npm test           # Vitest(純粋関数・送信待ちの列・画面の部品のテスト。画面の部品は jsdom + Testing Library)
npm run test:e2e   # Playwright(画面の通し確認。API は固定データに差し替えるのでバックエンド不要。端末の Chrome を使う)

# Backend
cd backend
./mvnw spring-boot:run   # ローカル起動 (http://localhost:8080, dev プロファイル / H2)
./mvnw test
# 本番構成(Flyway + スキーマ検証)でのテスト。マイグレーションを変更したら必ず実行
SPRING_PROFILES_ACTIVE=prod SPRING_JPA_HIBERNATE_DDL_AUTO=validate ./mvnw test

# コミット & push(下記「9. コミット規約」)
./scripts/push.sh "修正内容の要約"
```

ローカル実行に必要な環境変数: `GEMINI_API_KEY`, `ACCESS_LOG_KEY`, `DEEPL_AUTH_KEY`(frontend は `frontend/.env` に `VITE_API_BASE_URL`)。

## 8. 作業完了の定義

変更を終える前に以下を満たすこと:

1. frontend を変更した → `npm run lint` と `npm run build` と `npm test` が通る(CI と同じ)。画面の挙動を変えたら、ブラウザを手で動かして確かめる代わりに、`*.test.tsx`(部品)か `e2e/`(通し。`e2e/mockApi.ts` で API を差し替える)にテストを足し、`npm run test:e2e` も通す(e2e は CI(Frontend CI/CD)でも動くが、push 前にローカルで通しておく)
2. backend を変更した → `./mvnw test` が通る。スキーマ変更があればマイグレーションを追加し、prod プロファイルのテストも通る(GitHub Actions の Backend CI でも実行される)
3. 新機能・APIを追加した → [techStack.md](techStack.md) と、本ファイル「試験形式と対応機能」の表を更新
4. 秘密情報がコミットに含まれていない

## 9. コミット規約

- **コミットと push は `./scripts/push.sh "修正内容の要約" ["補足"]` で行う。** スクリプトが以下を自動で行う:
  1. 変更をすべてステージ(`git add -A`)
  2. 変更があった側の lint・build・test を実行し、失敗したら中断
  3. `YYYYMMDD - 修正内容の要約` の1行目と、変更ファイル一覧を本文に入れてコミット
  4. 現在のブランチを `origin` へ push
- 日付は `.githooks/prepare-commit-msg` が付与する(`push.sh` が `git config core.hooksPath .githooks` を設定するので、以後は VS Code などからのコミットにも付く)。
- 要約は `feat(<feature>): ...` / `fix(<feature>): ...` / `chore: ...` / `docs: ...` の形式(Conventional Commits)。`<feature>` は `writing`, `reading`, `listening`, `speaking`, `grammar`, `vocab`, `auth` など。日本語可。1コミット1目的。
- Claude Code は作業完了の定義(8章)を満たしたら、`push.sh` でコミット・push まで行う。
- `main` への push で本番デプロイされる(frontend: GitHub Pages、backend: Render)。

### バージョン番号

- 形式は `MAJOR.MINOR.PATCH`(例: `1.2.0`)。**正は `frontend/package.json` の `version`**。ビルドで埋め込まれ(`vite.config.ts` の `__APP_VERSION__`)、ヘッダーに `v1.2.0` と出る。backend の pom の version は使わない。
- 区分:
  - **MAJOR**: 今までの使い方や保存データを続けられない変更(DB を作り直す、学習記録の意味が変わる、端末の再登録が必要)。
  - **MINOR**: 利用者に見える新しい機能・新しい学習メニュー・画面の大きな作り直し。問題や単語を増やすだけでは上げない。
  - **PATCH**: 不具合の修正、文言・表示の調整、問題・単語の追加や直し、性能の改善。
- 上げ方:
  1. 変更を入れるコミットと同じコミットで `frontend/package.json` の `version` を上げる(`node scripts/bump-version.mjs [patch|minor|major]` が package-lock.json も合わせて直す)。Claude Code が push 前に区分を判断する。
  2. 1回の push に区分の違う変更があれば、一番大きい区分で上げる(MINOR と PATCH なら MINOR を上げて PATCH は 0 に戻す)。
  3. MAJOR・MINOR を上げたら、docs/versions.md に1行足す。PATCH は git のコミットの要約で追えるので、履歴には書かない。
- 版の履歴は [docs/versions.md](docs/versions.md) に書く(MINOR・MAJOR のみ)。

## 10. ロードマップ

次に進める作業と技能別の残りは [docs/roadmap.md](docs/roadmap.md)。

## 11. 要対応事項(使うために必要な修正・設定)

未完了だけを1行ずつ書く。詳しい手順・経緯は [docs/open-tasks.md](docs/open-tasks.md)。対応したら [docs/todo-archive.md](docs/todo-archive.md) に移す。

### 本人の作業が必要(コード外の設定)
- [ ] 単語帳の同梱語 5,952 語の意味・英文を人が確かめる(Claude が作成。公式リストではない)
- [ ] 使う端末(最大5台)を登録し、管理画面で心当たりのない端末がないか確かめる(`APP_ACCESS_KEY` は設定済み)
- [ ] アクセスログの週次レポートと学習記録のバックアップのメール(Secrets は設定済みで、2026-12-07 の定期実行は成功)が Gmail に届いているか、バックアップの添付がパスフレーズで復号できるかを確かめる

### 未対応(コード修正が必要)
- [ ] Speaking の発音・抑揚・間・英検の配点の目安が、実際の判定と合うか確かめる
