# English App - 技術スタック概要

英検準1級のライティング練習アプリ。問題出題とAI採点をGemini APIで行う。

## 構成

モノレポ構成(1リポジトリに frontend / backend を格納)。

```
english-app/
├── frontend/   TypeScript + React
├── backend/    Java + Spring Boot
└── .github/workflows/
```

## フロントエンド

| 項目              | 使用技術     |
| ----------------- | ------------ |
| 言語              | TypeScript   |
| フレームワーク    | React 19     |
| ビルドツール      | Vite         |
| ルーティング      | React Router |
| スタイリング      | Tailwind CSS |
| Node.jsバージョン | 24 (LTS)     |

**主な画面**

- ホーム画面:各機能への遷移メニュー、試験までの日数(`pages/ExamCountdown.tsx`)と、今日の30分メニュー(`pages/TodayMenuSection.tsx`。`GET /api/stats/summary` の学習ログから画面側の純粋関数 `shared/todayMenu.ts` が組み立てる。新しい API は無い。スピーキングなしのメニューも同時に出す)
- ライティング問題画面:出題 → 回答入力(語数カウント付き)→ AI採点(4観点・16点満点)
- スピーキング問題画面:出題 → 録音(`features/speaking/Recorder.tsx`)と同時に、ブラウザの音声認識(Web Speech API。無料。Chrome / Edge / Safari)で文字起こし → 文字起こしを直して AI 採点(`PartPractice.tsx`。4観点・16点満点)。録音は採点のときだけ 16kHz・モノラルの WAV にして Gemini に送る(発音・抑揚・間の目安を聞かせるため。保存はしない)。採点に送るのは文字起こしと録音。音声認識に対応していないブラウザでは文字起こしを手入力する(録音はできる)
- 英和辞書:パブリックドメインの [EJDict](https://github.com/kujirahand/EJDict) を `scripts/build-dictionary.mjs` で頭文字ごとの JSON にして同梱する(`src/generated/dictionary/`。約6MB。引いた頭文字の分だけ読み込み、サーバーは使わない)。単語帳の同梱語の意味は `vite.config.ts` の `virtual:wordbook-meanings` で問題集から取り込み、先に出す。過去形・複数形などは画面で原形に戻して引く(`features/dictionary/forms.ts`)
- 長文の一文ごとの文法解説:`frontend/src/content/readingAnalysis/<問題ID>.json`(Claude が作成。作り方は `scripts/analysis/README.md`)。開いた題の分だけ読み込む。本文と一致することを `SentenceAnalysis.test.tsx` で確かめる
- 単語帳の読み方の再生:ブラウザの読み上げ(Web Speech API の `speechSynthesis`。無料。米国英語の声を優先)で1語ずつ読む(`features/wordbook/pronounce.ts`)。サーバーの音声は使わない(新しい API は無い)
- 英検二次の通し模試(`/speaking/mock`):既存の `GET /api/speaking/question`・`POST /api/speaking/score` だけで動く(`features/speaking/InterviewMock.tsx`)。新しい API・テーブルは無い
- 間違えた問題の一覧(`/mistakes`):ブラウザに保存している解答履歴と同梱の問題集から、最後に間違えた問題を出す(`features/mistakes/`)。リスニングの台本だけ `GET /api/listening/practice/{setId}/reveal` で取る。新しい API は無い
- 文法の教科書(`/grammar-book`):章の本文(`content/grammarBook/chapters/<章>.json`)を画面に同梱し、章ごとに読み込む(`features/grammarBook/loadChapter.ts`)。読了・しおり・確認問題の最高点は端末ごとにブラウザへ保存する(`features/grammarBook/bookProgress.ts`)。項目の保存(☆)だけはサーバー(`grammar_book_saved_items`、`GET`・`PUT /api/grammar-book/saved`)に置き、端末をまたいで同じ一覧(`/grammar-book/saved`)を出す(`features/grammarBook/savedItems.ts`。ブラウザに控えてから裏で送り、サーバーからの取り直しは5分に1回まで)。内容の書き方は `docs/grammar-book.md`

## バックエンド

| 項目             | 使用技術                             |
| ---------------- | ------------------------------------ |
| 言語             | Java 25                              |
| フレームワーク   | Spring Boot                          |
| ビルドツール     | Maven (Maven Wrapper)                |
| HTTPクライアント | Spring RestClient(DeepL。Spring MVC に含まれる) |
| JSON処理         | Jackson                              |
| 外部AI連携       | Google Gemini API (gemini-2.5-flash) |

**主なAPI**

| メソッド | パス                    | 役割                                                          |
| -------- | ----------------------- | ------------------------------------------------------------- |
| GET      | `/api/writing/question` | Geminiに英検準1級形式の問題を生成させる                       |
| POST     | `/api/writing/score`    | 回答をGeminiに送り、内容・構成・語彙・文法の4観点で採点させる |
| POST     | `/api/speaking/score`   | 面接の1パート(ナレーションまたは Q&A の1問)の文字起こしを Gemini に送り、内容・構成・語彙・文法の4観点で採点させる(`speaking_records` に保存)。録音(WAV)を添えると発音・抑揚・間の目安も返す(参考値。合計には入らない) |
| GET      | `/api/speaking/history` | スピーキングの AI 採点の履歴(新しい順に最大30件。MyPage) |
| GET      | `/api/stats/summary`    | 学習ログ(`study_logs`)を技能別・形式別・日別に集計する(MyPage) |
| GET      | `/api/stats/history`    | 全技能の最近の学習50件                                         |
| GET      | `/api/practice/history?feature=` | 文法・語彙・読解・リスニングと、言い換え(`paraphrase`)・聞き分け(`minimal-pairs`)・ディクテーション(`dictation`)・シャドーイング(`shadowing`)の解答履歴(画面側で出題するため。画面がブラウザに保存する) |
| POST     | `/api/devices/register` | 合言葉でこの端末を登録し、端末専用の鍵を発行する(最大5台) |
| GET / DELETE | `/api/devices`(`/{id}`) | 登録済み端末の一覧・削除(管理画面) |
| GET      | `/api/level`            | 学習ログから経験値・レベル・期限(2027年3月末に Lv.100)までのペースを計算する |
| POST     | `/api/mock/start`       | 模試の問題一式を組む(`?exam=toeic`(既定)か `?exam=eiken`。英検は筆記 90 分 → リスニング 30 分。TOEIC は リスニング 94 問・45分、リーディング 100 問・75分) |
| POST     | `/api/mock/submit`      | 模試の解答(`exam`・区切りごと)を採点し、TOEIC は推定点(参考値)、英検は正答率とライティングの得点を返して保存する。英検のライティングは Gemini で採点(2題を同時に。失敗してもほかは採点) |
| GET      | `/api/mock/history`     | 過去の模試の結果(`?exam=toeic`(既定)か `eiken`。新しい順。MyPage の推移に使う)         |
| GET      | `/api/backup`          | 学習記録のバックアップ(JSON。端末の鍵ではなく `BACKUP_KEY` と一致するときだけ返す。週次の GitHub Actions が暗号化してメール送信する) |
| GET      | `/api/vocab/question`(文法も同様) | 復習日になった問題を出題する(1→3→7→14日の間隔反復)。通常の出題は画面が同梱の問題集から行うので、この API は復習だけ |
| GET      | `/api/wordbook/summary` | 単語帳の語数・色ごとの数・訳の調査が残っている数                 |
| GET / POST | `/api/wordbook/words` | 単語の一覧(`?color=`・`?q=`)・登録(読解からは `exampleEn` と `exampleAnswer` を付ける。同じ語・変化形があれば追加しない)。各語に品詞ごとの主な意味 `senses` を付ける(同梱語にある語だけ)と、同梱語の水準 `level`(1=600点〜4=930点) |
| PUT / DELETE | `/api/wordbook/words/{id}`(`/color`) | 訳の修正・色の変更(手動)・削除                       |
| PUT      | `/api/wordbook/words/{id}/important` | 重要語句の指定・解除(`{"important": true}`) |
| PUT      | `/api/idioms/{id}/important` | イディオムの重要語句の指定・解除 |
| GET      | `/api/wordbook/quiz/choice`(`/fill`) | 単語帳の4択(英単語→日本語)・穴埋め(日本語訳を見て英単語を入力)の出題。`exclude` に直近の語の ID を渡す。`important=true` なら重要語句だけから出す |
| POST     | `/api/wordbook/quiz/choice/answer`(`/fill/answer`) | 解答を採点し、練習記録と学習ログを保存する。結果に品詞ごとの主な意味 `senses` を付ける |
| POST | `/api/minimal-pairs/answer` | 聞き分け(音が似た2語を音声だけで選ぶ)の解答を学習ログ(技能 listening・形式 `minimal-pair`)に保存し、採点結果を返す(`spoken` と `answer` が同じなら正解)。出題・採点は画面が同梱のペア(`generated/minimalPairs.json`)で行う |
| POST | `/api/dictation/answer` | ディクテーション(1文の書き取り)の解答(空欄の語を `|` でつないだ文字列。空欄の位置ごとに採点する)を `dictation_records` と学習ログ(技能 listening・形式 `dictation`。全語が合えば正解)に保存し、一致した語の数を返す。出題・採点は画面が同梱のデータ(`generated/dictation.json`)で行い、サーバーは同じ規則(`DictationGrader`)で採点し直す |
| GET | `/api/dictation/history` | ディクテーションの最近の解答(新しい順・100件)。画面は聞き取れなかった語の一覧に使う |
| POST | `/api/shadowing/answer` | シャドーイング(1文を声に出す練習)の記録。ブラウザの音声認識の文字起こし(`spoken`)を `DictationGrader` で英文と比べて `shadowing_records` と学習ログ(技能 speaking・形式 `shadowing`。語の8割以上が合えば正解)に保存し、一致した語の数を返す。文は `DictationBank` のもの。画面の送信待ちの列が送る |
| POST | `/api/shadowing/feedback` | 録音(`audioWavBase64`。16kHz・モノラルの WAV の base64)を Gemini に聞かせ、発音・リズムの目安(`score` 0〜4・`unclearWords`・`feedback`・`tip`)を返す。録音は保存しない。利用者が押したときだけ呼ぶ |
| POST | `/api/paraphrase/answer` | 言い換えドリルの解答を学習ログ(技能 reading・形式 `paraphrase`)に保存し、正誤を返す。出題・採点は画面が同梱の問題(`generated/paraphrase.json`)で行い、サーバーは同じ規則で採点し直す |
| POST     | `/api/idioms/choice/answer`(`/fill/answer`) | イディオムの4択(日本語訳を選ぶ)・穴埋めの解答を学習ログに保存し、色と復習の状態(`idiom_progress`)に反映する。間違えると赤になる |
| GET / POST / DELETE | `/api/idiom-candidates`(`/{id}`) | イディオムの追加候補(英語だけ)の一覧・追加・削除。`/export` は夜間の書き出し用で `X-Access-Log-Key` が必要([docs/idiom-candidates.md](docs/idiom-candidates.md)) |
| GET | `/api/idioms/history` | イディオムの最近の解答(直近10件、新しい順。学習ログの `idiom-choice`・`idiom-fill` から引く。メニューの「最近の解答」) |
| GET / PUT | `/api/idioms/progress` / `/api/idioms/{id}/color` | イディオムの色(無色・赤・黄・青)と復習日の一覧 / 色の変更。出題の選び方は単語帳と同じ(画面の `idiomProgress.ts`) |
| GET      | `/api/wordbook/history` | 単語帳の直近の解答                                             |
| GET      | `/api/stories/progress` | 物語ごとの読み進み(しおりの位置と読み終えた話) |
| PUT      | `/api/stories/{id}/bookmark` | しおりを付ける(`partNo`・`paragraphNo`) |
| POST     | `/api/stories/{id}/parts/{no}/complete` | 話の理解確認の解答を採点・記録し、読了に入れ、しおりを次の話へ進める(`clientRequestId` で再送しても二重にならない) |

## インフラ / デプロイ

| 項目                        | 使用技術                      |
| --------------------------- | ----------------------------- |
| フロントエンド ホスティング | GitHub Pages                  |
| バックエンド ホスティング   | Render (Web Service)          |
| バックエンドの実行方式      | Docker (マルチステージビルド) |
| ソースコード管理            | GitHub                        |

**Dockerfileの構成(マルチステージビルド)**

- ビルドステージ: `eclipse-temurin:25-jdk` でMavenビルドを実行し、jarファイルを生成
- 実行ステージ: `eclipse-temurin:25-jre` に生成済みjarのみをコピーし、軽量なイメージで実行

## CI/CD (GitHub Actions)

| 項目     | 内容                                                |
| -------- | --------------------------------------------------- |
| トリガー | `main`ブランチへのpush (frontend配下の変更時)       |
| CI内容   | 依存関係インストール → Lint → Build                 |
| CD内容   | ビルド成果物をGitHub Pagesに自動デプロイ            |
| 権限設定 | `actions/deploy-pages` によるGitHub公式デプロイ方式 |

バックエンドはRenderのGitHub連携によるpush検知で自動ビルド・デプロイ(Render側のCI/CD機能を利用)。

**単語帳の登録した語の例文の補完(Gemini)**: 手動・読解から登録した語(同梱語でない語)に、例文・例文の訳・品詞・品詞ごとの意味を Gemini で補う(`WordbookEnrichmentService`)。登録の直後に裏で1語ずつ行い、取りこぼしは起動時と毎日の調査(7:00)で、1回30語まで補う。応答は検査し(例文が英語だけか・語を含むか・6〜40語か・品詞の名前が正しいか)、通らない項目は捨てる。既にある値は上書きしない。品詞ごとの意味は `wordbook_words.senses_json`、補った日時は `enriched_at`(V22)。

**単語帳の日本語訳の調査(スケジュール)**: 毎日 7:00(日本時間)に、訳が揃っていない単語だけを DeepL(無料版)で訳す。`@Scheduled` で動き、起動時に当日分が未実行なら実行する(Render が眠っていた場合の補充)。実行日は `app_state` に残す。失敗した語は翌日に取り直す。

## 環境変数

| 変数名              | 用途                                      | 設定場所       |
| ------------------- | ----------------------------------------- | -------------- |
| `VITE_API_BASE_URL` | フロントエンドが呼び出すバックエンドのURL | frontend/.env  |
| `GEMINI_API_KEY`    | Gemini API認証キー                        | Render環境変数 |
| `APP_ACCESS_KEY`    | 端末登録の合言葉。設定すると `/api/**` は登録済みの端末(ヘッダー `X-Device-Token`)だけが使える。各端末で初回に一度入力して登録する | Render環境変数 |
| `MAX_DEVICES`       | 登録できる端末の台数(既定5)。端末をすべて失くしたときに一時的に増やして登録し直す | Render環境変数(通常は未設定) |
| `ACCESS_LOG_KEY`    | アクセス履歴の閲覧キー                    | Render環境変数・GitHub Actions secrets |

## 学習を通じて扱った主なトラブルシューティング

- Node.jsバージョン不整合(非LTSバージョンによるエラー)
- nvmとシステムインストールJavaの競合
- Windows環境でのGitリポジトリ初期化・リモート接続
- Vite + GitHub Pagesのサブパス(`base`)設定
- Spring BootのBean注入エラー(環境変数未設定)
- Docker実行権限エラー(`chmod +x mvnw`)
- CORS設定によるローカル/本番環境の切り分け
- Gemini APIのモデル名変更・レート制限・APIキー制限

## テスト・PWA(2026-11-08 追加)

- **フロントエンドのテスト**: Vitest 5.1.0(devDependency、無料)。`npm test`(`vitest run`)。対象は純粋関数(出題の選び方 `picker.ts`、レベル計算、語彙ハイライト、読解速度、模試の表示用関数、今日の30分メニュー `todayMenu.ts`)と送信待ちの列(`outbox.ts`、fetch と localStorage をモック)。CI の build ジョブで Lint と Build の間に実行する。
- **画面の部品のテスト**: jsdom 31.0.1 + @testing-library/react 16.3.3 + @testing-library/user-event 14.6.10(いずれも devDependency、無料)。`src/**/*.test.tsx` の先頭に `// @vitest-environment jsdom` を書き、Vitest で動かす(`ChoiceQuiz`、`DisplaySettingsControl` など)。
- **画面の通しテスト(e2e)**: @playwright/test 1.65.1(devDependency、無料)。`npm run test:e2e`。`e2e/*.spec.ts`。ブラウザは端末の Chrome(`channel: "chrome"`)を使うので、ブラウザのダウンロードは不要。バックエンドは動かさず、`e2e/mockApi.ts` が `/api/**` を固定データで返す。開発サーバーは Playwright が起動する(起動済みなら使い回す)。CI には入れていない。
- **PWA**: `public/manifest.webmanifest` と `public/sw.js`。本番のみ登録する(`main.tsx`)。navigate は network-first(失敗時はキャッシュの index.html)、同一オリジンの `assets/`・問題集・favicon・manifest は cache-first、`/api/` と別オリジンはキャッシュしない。`CACHE_NAME` で世代を管理し、`skipWaiting` は使わない。アイコンは SVG のみ(Chrome のインストール条件を満たさない可能性があり、192px・512px の PNG は未作成)。
- **DB マイグレーション**: `V13__reading_speeds_and_mock_exams.sql`(`reading_speeds`、`mock_exams`)。

## 応答の速さ(2026-11-18 追加)

- **今日の30分メニューの即表示**: 保存済みのメニューと最後に取得した学習時間を、サーバーの応答を待たずに出す(`pages/TodayMenuSection.tsx`)。応答が返ったら済みの印と学習時間を更新する。画面のテストは `TodayMenuSection.test.tsx`(jsdom)。
- **CORS のプリフライトのキャッシュ**: `SecurityConfig` で `Access-Control-Max-Age` を1時間にする(`CorsConfigTests`)。
- **起動後のウォームアップ**: `config/WarmUp`。本番プロファイルの `app.warmup=${APP_WARMUP:true}` で有効。遅延初期化(`spring.main.lazy-initialization=true`)のため最初の API 呼び出しが部品の読み込みで遅くなるのを、ホーム画面が呼ぶ API を別スレッドで先に呼んで済ませる(`WarmUpTests`)。
- **起動を軽くする設定**(`application.properties`、2026-12-21): 本番は外部 DB と CPU 0.1 の Render で起動が遅いので、(1) Hibernate の準備を別スレッドで進める(`spring.data.jpa.repositories.bootstrap-mode=deferred`)、(2) 起動時(ポートが開く前)に作られるフィルタ・定期処理の部品(`AccessLogFilter`・`DeviceFilter`・`AccessLogService`・`WordbookJobs`)は DB を使う部品を `@Lazy` で受け取る、(3) open-in-view を切る(エンティティに関連が無いため)、(4) 使っていない Gemini のキャッシュ機能(`enable-cached-content=false`。有効だと Gemini の部品が起動の最初に作られる)と、公開していない自動計測(JVM・Tomcat・DB・HTTP のメトリクス。`spring.autoconfigure.exclude`)を切る、(5) まとめて更新するときの DB との往復を減らす(`hibernate.jdbc.batch_size=50`)。手元(1コア・Java 21・H2)では、`/health` が返るまでに使う CPU 時間が約2〜3割減った(測定のばらつきは大きい)。Flyway の確認は従来どおりポートが開く前に行う。
- **日ごとの記録**: `GET /api/stats/day?date=yyyy-MM-dd` が、その日(日本時間)の学習ログを新しい順に返す(`StudyLogDayQueryTests`)。ホームの「今週の学習」で日を押したときに使う。
- **今週の学習の集計**: `StatsService` が形式別(`types`)に直近7日(`week`)と技能(`skill`)を持つ(`StatsServiceTests`)。画面は `shared/weeklyReport.ts`(`weeklyReport.test.ts`)・`pages/WeeklyStatsSection.tsx`(`WeeklyStatsSection.test.tsx`、e2e は `e2e/home.spec.ts`)。バックエンドより先に画面が配信されても壊れないよう、`week`・`skill` が無い応答では形式別の表だけを省く。
- **問題集の形式別の分割**: 読解・リスニングの同梱問題集を形式ごとの別チャンクにした(`QuestionExportTests` が `reading/<type>.json`・`listening/<type>.json`・`index.json` を書き出す。形式が減ったときの古いファイルも検出する)。`api/localQuestions.ts` が開いた形式だけを読み込む(`localQuestions.test.ts`)。gzip 後の転送量は、リスニング Part 3 で 432KB→106KB、読解 Part 7 で 484KB→215KB。まだ開いていない形式はオフラインでは開けない(開いた形式は PWA のキャッシュに残る)。
- **レベル・弱点分析のキャッシュ**: `common/SignatureCache`。記録の件数と最大 ID(`TableSignature`。`StudyLogRepository` など各リポジトリの `signature`)が前回と同じなら、前回の計算結果を返す(`SummaryCacheTests`)。印を先に読んでから全件を読むので、読む間に記録が増えても古い結果が残らない。今日の日付で決まる部分(連続日数・予定ペース・直近14日)は毎回組み立てる。メモリだけに置くので、再起動で消え、1台構成が前提。
- **測定の目安(このPC。Render は CPU 0.1 で約10倍遅いと推定)**: 再起動直後の最初の `/api/level` は、ウォームアップ前 422ms、後 14ms。本番への往復は最低 0.17〜0.47 秒、プリフライトは 0.17〜0.39 秒。
