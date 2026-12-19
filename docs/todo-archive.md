# 対応済みの要対応事項(アーカイブ)

CLAUDE.md の「11. 要対応事項」から移した、対応済みの項目。

### 対応済み(20261026)
- [x] dev / prod の DB 設定を分離。prod は Flyway でスキーマ管理(V5: roles 列・words・recordings、V6: 出題中の問題・リスニング記録)
- [x] 文法・リスニングの正解を DB に保存(再起動しても採点できる)。リスニングの解答も記録するように
- [x] CORS を GitHub Pages とローカルのみに制限、`/env` エンドポイントの公開を停止
- [x] `ListeningController` を `ListeningService` / `TtsService` に分割し、未使用の `/generate`・`/auto-generate` を削除
- [x] 文法問題の出題が遅い: Gemini 生成をやめ、問題集(`questions/grammar/*.json`、現在1016問)から出題。画面側で次の問題を先読み。日本時間 6:00〜翌1:00 は GitHub Actions(`keep-alive.yml`)で Render の停止を防止

### 完了した項目(CLAUDE.md の「11. 要対応事項」から移した)

- [x] **Render の環境変数を確認する**: `SPRING_PROFILES_ACTIVE=prod`、`SPRING_DATASOURCE_URL`(`jdbc:postgresql://...` 形式)/ `SPRING_DATASOURCE_USERNAME` / `SPRING_DATASOURCE_PASSWORD`。2026-11-21 に、起動ログの `Active profiles=[prod], datasource=external` で外部 DB に接続できていることを確認した。本番で DB の接続先か `APP_ACCESS_KEY` が未設定なら、起動を失敗させる(`config/ProductionConfigGuard`。本番プロファイルのテストと Docker のビルド時の起動は `APP_STRICT_CONFIG=false` で切る)。無料の PostgreSQL は Render Postgres(無料版は期限あり)や Neon / Supabase など
- [x] 生成音声が Render のディスクに保存されていて、再デプロイで消える問題: 音声をあらかじめ作って GitHub Releases に置くようにした(20261115)。サーバーで作る音声(置いていないセット)は、今も再デプロイで消える。新しいセットの音声を置く作業は、毎日のリスニング追加の手順に入っていない(クラウドの実行環境では edge-tts が動くか未確認)
- [x] Speaking の AI 採点(ブラウザの音声認識で文字起こし+Gemini で採点)を追加(20261115)。採点履歴の画面(`speaking_records` の一覧。MyPage の `SpeakingHistorySection`)も対応済み。採点の質を確かめる実機の確認は未実施
- [x] 出題順の改善(一巡するまで重複なし・選択肢のシャッフル・間違えた問題の優先)とログイン廃止(20261026)
- [x] MyPage に全技能の学習ログ(技能別の時間・正答率、日別グラフ、苦手な形式、最近の履歴)を表示(20261031)
- [x] 間違えた語彙・文法問題の間隔反復(20261031)
- [x] リスニングの台本・和訳を問題集に同梱しない(公開サイトの配信ファイルから読めないように)。解答後は `/api/listening/practice/{id}/reveal` から取る(20261103)
- [x] 録音アップロードの API を削除(録音はブラウザ内だけで扱う)。CI の `JWT_SECRET` を削除(20261103)
- [x] Gemini 呼び出しを `common/GeminiApiClient` に共通化(失敗時は 502 とメッセージを返す)。外部APIを `XxxApiClient` に分離し、Reading の処理を `ReadingService` に移動(20261028)
- [x] 採点ロジックのテスト(`WritingServiceTests`)と端末認可のテスト(`DeviceTests`)を追加(20261103)
- [x] 模試(TOEIC L&R)・推定点・PWA・フロントエンドのテスト(Vitest)を追加(20261108)。模試の推定点は仮の換算なので、公式の換算が分かったら `ToeicEstimate` を差し替える

### 対応済み(20261202)
- [x] TOEIC Part 2 の直したセット(`l1157`〜`l1264`、108 件)と Part 1 の追加分(`l1301`〜`l1350`、50 件)の音声を GitHub Releases(`audio-2`)に置いた。リリースの音声は `l1039` 以降を含む 262 セットを作成(22.9 分、失敗 0)。実行前に `edge-tts` が入っておらず(HTTP 500)、`python -m pip install "edge-tts>=7.3.1"` で入れた(7.4.2)

### 対応済み(20261207)
- [x] テストが不足: 読解・リスニング・スピーキング・模試・履歴・バックアップの Controller の API テストと、模試(`Mock.tsx`・結果画面)・英検の語彙(`Vocab.tsx`)・イディオムの4択(`IdiomChoice.tsx`)・MyPage の学習時間とスピーキング履歴の欄の部品テスト、スマホ幅(360・390px)の横はみ出しの e2e(`mobile.spec.ts`)を追加

### 対応済み(20261219)
- [x] Render の不要な環境変数 `JWT_SECRET` / `ADMIN_REGISTRATION_SECRET` / `GUARDIAN_API_KEY` を削除した(利用者が対応)
- [x] Render の Build Filters の Included Paths に `backend/**` を入れた(利用者が対応)
- [x] cron-job.org による起動維持の ping は、運用をやめた(利用者の判断)
