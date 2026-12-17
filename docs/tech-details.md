# 技術スタック(詳細)

CLAUDE.md の要点の詳細。インフラ・音声・デプロイの仕組みを確かめるときに読む。

## 3. 技術スタック

詳細は [techStack.md](techStack.md)。要点のみ:

- **モノレポ**: `frontend/`(React 19 + TypeScript + Vite + Tailwind CSS v4 + React Router 7)、`backend/`(Java 25 + Spring Boot 4 + Maven Wrapper)
- **DB**: プロファイルで切り替える。`dev`(既定): H2 インメモリ + `ddl-auto=update` + Flyway 無効 / `prod`: `SPRING_DATASOURCE_URL` の DB + Flyway でスキーマ管理(`ddl-auto=none`)
- **認証**: なし(Spring Security は CORS 設定のためだけに使い、全リクエストを許可)
- **AI**: Google Gemini(Spring AI `spring-ai-starter-model-google-genai`、モデル `gemini-2.5-flash`)
- **外部API**: DeepL(翻訳。単語帳の日本語訳の調査に使う)
- **TTS**: `backend/tts/generate_tts.py`(edge-tts 7.3.1 以上。7.2.8 は Microsoft から 403 を受けて音声を作れない。読み上げの速さは `TTS_RATE`、既定 -10%。標準だと間の無音を含めて1分に約180〜210語で、本番の試験より速い。速さを変えたら `TtsService` の `VOICE_PROFILE` も変える)+ ffmpeg。**音声はあらかじめ作って GitHub Releases に置く**(`scripts/audio/pregenerate.py`。リリース `audio-<ID を1000で割った商+1>` に `<セットID>.mp3`。画面は `features/listening/audioUrl.ts` の URL を先に再生し、無ければサーバーで作り、それも失敗すればブラウザの声)。この準備は再生ボタンを押す前に始める(`features/listening/audioPrepare.ts`。問題を出した時点で読み込み、練習では解答した時点で次のセットを選んで(`PracticeSetPage` の `onNextPicked`)、模試では次のセットの音声を先に読み込む)。サーバーで作る音声は Render のディスクに置くのでデプロイのたびに消え、edge-tts が止まると品質も下がるため。新しいセットを足したら、このPCで `scripts/audio/run-pregenerate.ps1` を実行して置く(置くまではサーバーで作るので、再生までに時間がかかる。2026-12-02 に `l1039` 以降・Part 2 の直したセット `l1157`〜`l1264`(古い音声が流れないよう新しい ID に移した)・Part 1 の `l1301`〜`l1350` を置いた。この処理は `edge-tts` が Python に入っていないと全件 HTTP 500 で失敗するので、失敗したらまず `python -m pip show edge-tts` を確認する)。失敗時はブラウザの `speechSynthesis` にフォールバックする。サーバーで音声を作る処理(`TtsService`)は、edge-tts のスクリプトを120秒・ffmpeg を60秒までしか待たず(超えたら強制終了)、同じ台本の同時の依頼は1つの作成を共有する。失敗の詳しい原因(パス・スクリプトの出力)は画面に返さずログだけに残す。ブラウザの声は、声の名前から性別を判断して話者に合うものを選ぶ(順番だけで選ぶと、Man も Woman も同じ男性の声になる。`features/listening/browserVoice.ts`)。音声が男女で同じ声に聞こえたら、サーバーの音声が作れず(edge-tts の版・通信)ブラウザの読み上げに切り替わっていないかを疑う
- **デプロイ**: frontend → GitHub Pages(GitHub Actions)、backend → Render(Docker、push で自動デプロイ)。Render 無料プラン(CPU 0.1)での起動を速くするため、Dockerfile で Java 25 の AOT キャッシュを作り、本番は遅延初期化(`spring.main.lazy-initialization=true`)で起動する(CPU 0.1 の実測で約4分→約1分)。停止を防ぐ ping は `keep-alive.yml` と cron-job.org の両方で、日本時間 6:00〜23:00 に10分ごとに `/health` を叩く。GitHub の定期実行は数時間遅れる・間引かれるので、`keep-alive.yml` は1回の実行の中で10分ごとに叩き続け(約5時間半)、終わる15分前に次の実行を自分で呼ぶ(`workflow_dispatch`。concurrency で前の実行の終了を待つ)。毎正時の定期実行は朝の開始とつなぎが切れたときの拾い直し用。遅延初期化だと、再起動後の最初の API 呼び出しが部品の読み込みで遅くなる(本番と同じ設定のローカル実測で `/api/level` の初回は 422ms、2回目以降は約 15〜20ms。CPU 0.1 の Render では約10倍)ので、起動後に `config/WarmUp` がホーム画面で呼ぶ API(レベル・統計・復習件数・解答履歴)を別スレッドで先に呼んで温める(本番プロファイルの `app.warmup`。環境変数 `APP_WARMUP=false` で止められる。外部 DB にも接続する)。別ドメイン(GitHub Pages → Render)の API 呼び出しは、確認用の通信(CORS のプリフライト)が先に入るので、`Access-Control-Max-Age` を1時間にしてブラウザに覚えさせる(`SecurityConfig`。無いと約5秒しか覚えず、ほぼ毎回 0.2〜0.4 秒増える)。画面のヘッダーには、開いている版の番号と日時(`v1.2.0 ・ 2026/11/22 15:16`)を小さく出す。サーバーの `/info` の commit が、この画面の HEAD とも、この画面をビルドした時点で最後に `backend/` を変えたコミットとも違えば「サーバーが別の版です」と出す(`shared/components/BuildVersion.tsx`・`isServerMismatch`。Render は `backend/**` の変更のときだけデプロイするので、画面だけを変えたコミットではサーバーは前のコミットのまま。画面はバックエンドだけの変更でも作り直す(`frontend-ci-cd.yml` の paths に `backend/**`。`git log -- ../backend` のため全履歴を取る `fetch-depth: 0`)。番号は `__APP_VERSION__`、commit と日時は git の HEAD から `vite.config.ts` が埋め込む。`shared/buildInfo.ts`)。番号の決まりは本ファイル「9. コミット規約」の「バージョン番号」。push したコードが反映されたかは `/info` の `commit`(Render が実行時に渡す `RENDER_GIT_COMMIT`)が push したコミットと一致するかで確かめる。自動デプロイには GitHub に Render の GitHub App が入っている必要がある(外れていると push を検知できず、手動デプロイしか起きない。2026-11-02 に入れ直した)

**運用は無料枠のみ。** 新しいライブラリ・外部サービスを導入する場合は、無料で使えることを確認し、techStack.md に追記する。有料プランが必要なサービスは導入しない(音声認識はブラウザの Web Speech API など、無料の手段を先に検討する)。

利用者は本人のみなので、マルチユーザー向けの作り込み(利用規約、細かい権限管理、スケーリング)はしない。ただしアプリは公開 URL で動くため、認証と秘密情報の管理は手を抜かない。
