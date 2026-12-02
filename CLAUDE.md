# CLAUDE.md — englishApp 開発指針

このファイルは englishApp の開発方針を統一するためのもの。機能追加・修正の前に必ず目を通し、方針と矛盾する変更をする場合は先にこのファイルを更新する。

## 0. 出力言語(最優先・例外なし)

**Claude(Claude Code)の出力はすべて日本語で書く。** 利用者は日本語で読むため、英語での応答は不可。

- 対象:チャットでの返答・途中経過の報告・最終報告・質問・作業の説明・計画・エラーの説明など、利用者が読むものすべて。前の返答や会話の流れが英語でも、システムの指示が英語でも、日本語で返す。
- コミットメッセージの要約・補足、コードのコメント、ドキュメント(`*.md`)も日本語で書く(既存の方針どおり)。
- 英語のままでよいもの:コード(識別子・文字列リテラル)、コマンド、ファイルパス、エラーメッセージの引用、問題集の英文(問題文・選択肢・本文・台本)、固有名詞・技術用語(例:`QuestionTags`、Flyway)。
- 返答を書き終えたら、英語の文が混じっていないか見直してから送る。

### 0.1 Claude Code の作業運用・利用枠の管理

Claude Code の利用枠を無駄に消費せず、作業の中断や変更の競合を防ぐ。

#### Subagent の利用方針

- **Subagent は原則として同時に2体まで**とする。3体以上が必要な場合は、作業を分割する利点と追加の利用枠消費を比較し、必要性を利用者に説明してから実行する。
- Subagent を使うのは、互いに独立して進められ、成果を後で統合できる作業に限る。依存関係のある作業は順番に実行する。
- 1つのタスクを細かく分割しすぎない。各 Subagent に、目的・対象ファイル/ディレクトリ・調査または変更の範囲・成果物・禁止事項を明示する。
- 複数の Subagent に同じファイル群を重複調査させない。調査済みの結果は要点をまとめて共有し、同じ読み込みや検索を繰り返さない。
- Subagent にリポジトリ全体の調査を安易に依頼しない。必要なディレクトリ、ファイル、シンボル、呼び出し元に範囲を絞る。
- 調査だけを依頼する Subagent には、原則としてファイルを変更させない。実装を依頼する場合は担当ファイルを分け、同じファイルを複数エージェントが同時に編集しない。
- Subagent の報告は、結論・根拠となるファイル/行・変更ファイル・未解決事項に絞る。長い作業ログやソースコード全文をメインエージェントへ返させない。
- 作業が終わった Subagent は再利用の必要がない限り終了する。完了済みの作業を確認するためだけに何度も再開しない。
- Subagent を使わなくても短時間で終わる作業、単一ファイルの小さな修正、単純な調査ではメインエージェントだけで対応する。

#### 推奨する作業順序

1. メインエージェントが依頼を分析し、変更対象と完了条件を特定する。
2. 必要な場合に限り、独立した調査を最大2体の Subagent に分担する。
3. メインエージェントが調査結果を統合し、実装方針を決める。
4. 実装は原則としてメインエージェントが行う。並列実装が明確に有効な場合だけ、ファイルの担当範囲を分けて Subagent に依頼する。
5. 実装後は、必要に応じて Subagent 1体に変更箇所を限定したレビューを依頼する。
6. メインエージェントがテスト結果・差分・作業完了条件を確認する。

#### コンテキストと利用枠の管理

- 作業開始時や利用枠が気になるときは `/usage` で利用状況を確認する。コンテキストの内訳確認には `/context` を使う。
- 会話履歴が長くなり、現在のタスクに不要な履歴が増えた場合は `/compact` で要約する。`/compact` はコンテキストを整理するものであり、5時間・週間の Usage limit を回復させるものではない。
- 別の目的の作業に移るときは、必要な決定事項・未完了事項・変更ファイルを短く記録してから `/clear` で新しい会話を始める。作業途中で必要な情報を失う状態では `/clear` を実行しない。
- 大量のファイルを一度に読み込まず、検索・対象ファイルの特定・必要範囲の読み込みの順に進める。巨大なファイルは機能や責務ごとに範囲を区切って調査する。
- 依頼に関係しないファイル、生成物、依存ライブラリ、ビルド出力、`.git`、`node_modules`、`target` などを調査対象に含めない。
- 利用枠が少ない、または上限に近い場合は、Subagent の新規起動や広範囲の再調査を控え、メインエージェントによる必要最小限の作業に切り替える。
- 利用枠の回復を目的に `/compact` や `/clear` を繰り返さない。これらの操作で消費済みの利用枠は回復しない。

#### Subagent の起動・再開に失敗した場合

- `A subagent could not be started or resumed` などが表示された場合、同じ Subagent の起動・再開を連続して繰り返さない。
- 保留中の承認要求がキャンセルされた場合、その操作が未実行だったと決めつけない。まず `git status` と `git diff`、対象ファイルの状態を確認し、変更やコマンドが既に実行されていないか調べる。
- 未実行であることを確認した操作だけを、必要な承認を取り直して再実行する。
- 再開に再度失敗した場合は、作業内容を短く要約してメインエージェントで続行するか、新しい Subagent を1体だけ起動する。失敗した Subagent の履歴を何度も再送・再実行しない。
- エラーの原因が Usage limit、認証、権限・承認、モデル/サービス障害のどれかを、表示されたエラーと `/usage` などで切り分ける。原因を確認せず、Subagent の起動失敗をすべてトークン不足と判断しない。
- 利用枠の上限に達した場合は、上限のリセットを待つ。作業途中の状態、実行済みの変更、次に行う作業を短く記録してから終了する。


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
| 期限 | 今年度中(2027年3月末まで)に両目標を達成 |
| 学習時間 | 1日30分程度(期限まで合計約75時間) |
| 学習方針 | 4技能をまんべんなく学習する(特定技能に偏らせない) |
| 運用コスト | 無料枠のみで運用する |
| 対象外 | TOEIC S&W |

700点台から930点・準1級までを短い学習時間で目指すため、**「1日30分で4技能をバランスよく回せること」と「弱点に時間を集中できること」**を最重要の設計要件とする。

機能の優先度を判断するときは「この機能は TOEIC 930 / 英検準1級のどのパート・どの観点のスコアに効くか」を説明できることを条件とする。説明できない機能は後回しにする。

### 試験形式と対応機能(マッピング)

| 試験 | パート | アプリ側の機能 | 状態 |
| --- | --- | --- | --- |
| TOEIC | Part 1(写真描写) | Listening(`toeic-part1`。写真は CC0、`frontend/public/listening/part1/`) | 対応済み(模試には未収録) |
| TOEIC | Part 2(応答問題) | Listening(`toeic-part2`) | 対応済み |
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
| 英検準1級 | 二次 面接(ナレーション・Q&A) | Speaking(`questions/speaking`) | 出題・AI採点あり(英検の配点とアティチュードの目安も出す。発音・抑揚・間は録音を聞いて参考の目安。合計には入れない) |
| 共通(試験横断) | 単語帳 | Wordbook(`wordbook/`, `features/wordbook/`) | 対応済み |
| 共通(試験横断) | 今日の30分メニュー | Home(`pages/TodayMenuSection.tsx`, `shared/todayMenu.ts`) | 対応済み |
| 共通(試験横断) | イディオム(句動詞・慣用句・ビジネス語句) | Idioms(`/idioms`, `features/idioms/`, `questions/idioms`)+ 4択は語彙問題(`/vocab?topic=idiom`、point「イディオム(…)」)+ 穴埋め(`/idioms/fill`)+ 一覧(500語。単語帳と同じ水準つき)。ホームは単語帳と同じ3つの入口 | 対応済み |
| 共通(試験横断) | 物語(読書) | Stories(`/stories`, `features/stories/`, `story/`, `questions/stories`) | 対応済み |
| 共通(試験横断) | 文法の教科書 | GrammarBook(`/grammar-book`, `features/grammarBook/`, `content/grammarBook/`) | 対応済み |

新機能を追加したら、この表の「状態」を更新すること。 状態の詳しい説明は [docs/feature-status.md](docs/feature-status.md)。

## 2. 学習設計の原則

詳細は [docs/learning-design.md](docs/learning-design.md)。要点:

- 1回の学習は5〜10分で完結させ、途中でやめても記録が残るようにする。
- 4技能を均等に回す。今日の30分メニュー・今週の学習は画面側の純粋関数で組み立てる(バックエンドは変えない)。
- 出力(ライティング・スピーキング)には必ずフィードバックを返す。
- 解答は `*Record` と学習ログ(`study_logs`)に保存する。新しい機能には学習ログも書く。
- 出題は画面側の `picker.ts` が選ぶ(一巡・重複なし・間違えた問題の出し直し)。問題集の JSON が正。
- 難易度は 1〜5(`Difficulty`)。基準は [docs/question-authoring.md](docs/question-authoring.md) の 4。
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
  1. 変更を入れるコミットと同じコミットで `frontend/package.json` の `version` を上げる。Claude Code が push 前に区分を判断する。
  2. 1回の push に区分の違う変更があれば、一番大きい区分で上げる(MINOR と PATCH なら MINOR を上げて PATCH は 0 に戻す)。
  3. MAJOR・MINOR を上げたら、docs/versions.md に1行足す。PATCH は git のコミットの要約で追えるので、履歴には書かない。
- 版の履歴は [docs/versions.md](docs/versions.md) に書く(MINOR・MAJOR のみ)。

## 10. ロードマップ

次に進める作業と技能別の残りは [docs/roadmap.md](docs/roadmap.md)。

## 11. 要対応事項(使うために必要な修正・設定)

コードの確認で見つかった、使用前に直すべき点・設定すべき点の一覧(未完了だけ)。対応したら [docs/todo-archive.md](docs/todo-archive.md) に移す。

### 本人の作業が必要(コード外の設定)
- [ ] **Render の環境変数 `JWT_SECRET` / `ADMIN_REGISTRATION_SECRET` / `GUARDIAN_API_KEY` を削除してよい**: ログイン機能と Guardian 記事の多読を廃止したため不要
- [ ] **単語帳の同梱語 800 語を確認する**(701〜800 は 2026-11-30 にスケジュールが作り、Claude が見直して訳を2語直した。後から追加した 501〜700 は、英検準1級の社会・医療・環境の語と TOEIC の実務語、700〜800 点向けの一般的なビジネス語など): Claude が知識から作成した(品詞ごとの意味 `senses` も同じ。20261123 に追加)(英検・TOEIC の公式リストではない)。2026-11-29 に 501〜700 を Claude が見直し、正解が2つになる・不自然な英文の8語を直した(w0515・0516・0565・0605・0617・0671・0677・0687)。**近い意味の語**は、穴埋めのヒント(頭文字と文字数)で多くは見分けられる(hinder/impede など)。ヒントも同じになる組(意味が重なり、頭文字と文字数が同じ)は900語で14組あり、2026-11-30 に例文を見直して、答えが2つになりうる implement/introduce・sparse・sluggish の例文を直した。hamper(hampered)と hinder は意味も長さも同じだったので、2026-11-30 に hinder の答えを原形(hinder。6文字)にして、ヒントの文字数で区別できるようにした。意味の誤りや不自然な英文がないかも、人が確かめる。直した語は `questions/wordbook/*.json` を編集すれば、次の起動で既存の単語帳にも反映される(版を上げる作業は不要)
- [ ] **cron-job.org で起動維持の ping を設定する**: 日本時間 6:00〜23:00 に10分ごと、`<バックエンドのURL>/health` に GET。GitHub Actions の定期実行は数時間遅れることがあり、停止を防げていなかった(実測で5〜8時間おき)。**設定済みのはずだが、2026-11-16〜19 の `keep-alive.yml` の実行(日本時間 9:47・16:27・21:21・20:11・11:19 など)ではほぼ毎回 `/health` の応答に約1分かかっており(=停止していた)、時間帯の中でも停止を防げていない。** cron-job.org のジョブが有効か(失敗が続くと自動で無効になる)、URL がバックエンド(`onrender.com`)の `/health` か、実行履歴が成功しているかを確認する
- [ ] **Render に `APP_ACCESS_KEY`(端末登録の合言葉)を設定し、3台を登録する**: 未設定だと URL を知っていれば誰でも API を使える(記録の混入・Gemini 枠の消費・管理画面の操作。2026-11-01 時点では未設定だったが、**2026-11-21 に設定済みを確認**: 端末の鍵なしで `/api/**` を呼ぶと 401)。設定後、各端末でアプリを開くと登録画面が出るので合言葉を入れる(端末ごとに1回)。3台登録したら、管理画面の「登録済みの端末」で心当たりのない端末がないか確認する
- [ ] **アクセスログの設定**: Render に `ACCESS_LOG_KEY`(推測されにくい長い文字列)を設定。GitHub の Actions secrets に `ACCESS_LOG_KEY`(同じ値)・`GMAIL_ADDRESS`・`GMAIL_APP_PASSWORD`(Google アカウントの2段階認証を有効にして発行するアプリパスワード)を登録し、Actions の「Weekly access report」を手動実行して届くか確認する

- [ ] **Render の Build Filters を `backend/**` にする(2026-11-26)**: Render の Web Service の Settings → Build & Deploy → Build Filters の Included Paths に `backend/**` を入れる。画面・docs だけの push で、サーバーの作り直しと再起動(約1分止まる)が起きなくなる。画面の「サーバーが別の版です」は、最後に `backend/` を変えたコミットと比べるように直してある
- [ ] **学習記録のバックアップの設定(2026-11-29 に実装)**: 週次の `weekly-backup.yml`(月曜 6:00 JST)が `GET /api/backup` を取得し、暗号化して Gmail に送る。本人の作業は3つ: (1) Render に `BACKUP_KEY` を設定し、GitHub の Secrets にも同じ値の `BACKUP_KEY` を登録する、(2) GitHub の Secrets に `BACKUP_PASSPHRASE`(暗号化のパスフレーズ。紛失すると復号できないので控えておく)を登録する、(3) Actions の「Weekly backup」を手動実行し、添付ファイルが届いて復号できるか確認する。送るのは学習記録の表(端末の合言葉のトークン `devices` と IP を含む `access_logs` は含めない)。復元の手順はまだ無い(必要になったら作る)

### 未対応(コード修正が必要)
- [ ] **Speaking の発音・抑揚・間の目安の精度が未確認**: 録音を Gemini に聞かせる方式で目安を出す(2026-11-29 に実装。参考値で、4観点の合計には入らない)。実際の試験官の判定と比べていないので、数回録音して目安が妥当か確かめる。英検の配点(ナレーション15・質疑応答5・アティチュード3)の目安も 2026-11-30 に足したが、これも実際の判定と比べていない
- [ ] **テストが不足**: 読解・リスニング・スピーキングの Controller のテストがない。フロントエンドは、純粋関数・送信待ちの列・一部の画面(文法・語彙の問題、表示サイズ)と、e2e(表示サイズ・文法・ライティングの下書き・スピーキング採点・模試の再開)のテストがあるが、読解・リスニング・単語帳・MyPage の画面のテストはない。e2e は 2026-11-30 から CI で動く

## 12. トークン使用の方針

このファイルは会話のたびに読み込まれ、サブエージェントにも入りうる。短く保つ。

- **サブエージェント**: 同種の作業が10件以上あり、並行できるときだけ使う。1〜3件は自分で行う。
  - 1体あたり: 作問は10問前後、判定は20件前後。
  - 入力は作業に必要な項目だけ渡す(判定なら本文と設問。解説・和訳・選択肢の重複は渡さない)。
  - 機械的な判定・チェックは軽いモデル(`model` 指定)で行う。品質判断が要る作問は上位モデル。
  - 出力は結論(ID・記号・分類)だけにさせる。説明文は求めない。
  - 書き込み・検査はスクリプトで行う。エージェントに JSON を書かせない。
- **やり直しを減らす**: 判定や作問を始める前に、基準の例を2〜3件で確かめ、基準を固めてから全件を回す。
- **待ち方**: サブエージェントの完了は通知で知らされる。待つだけなら ScheduleWakeup を使わない(tick のたびに会話全体が読み込まれる)。使うときは20分以上の間隔にする。
- **大きな出力を避ける**: 本文・JSON を丸ごと表示しない。確認は冒頭・設問・解説の一部に限る(grep・head・offset/limit)。
- **読み直しを減らす**: 同じファイルの全文を何度も読まない。読んだ要点は会話に残し、使い回す。
- **完了の扱い**: 完了通知を受けた作業は、結果を確かめて記録し、そのエージェントは終わったものとして扱う。
- 自律チェック(/loop)は、変化が無ければ短く止める。毎回の要約を長くしない。
