# 要対応事項(詳細)

CLAUDE.md の「11. 要対応事項」の各項目の、詳しい手順と経緯。CLAUDE.md には1行ずつだけ置く。
対応したら、ここと CLAUDE.md の両方から消して [todo-archive.md](todo-archive.md) に移す。

コードの確認で見つかった、使用前に直すべき点・設定すべき点の一覧(未完了だけ)。対応したら [docs/todo-archive.md](docs/todo-archive.md) に移す。

### 本人の作業が必要(コード外の設定)
- [ ] **Render の環境変数 `JWT_SECRET` / `ADMIN_REGISTRATION_SECRET` / `GUARDIAN_API_KEY` を削除してよい**: ログイン機能と Guardian 記事の多読を廃止したため不要。最後に残っていた `scripts/push.sh` の `JWT_SECRET` も 2026-12-05 に外したので、コードからの参照はない。Render の Dashboard → 対象の Web Service → Environment で3つを削除して Save する(再デプロイが走る)
- [ ] **単語帳の同梱語 1,400 語を確認する**(2026-12-05 に、穴埋めの答えが2つになりうる組を `scripts/questions/wordbook_hints.py` で全語について洗い出し、区別できない7語(w0002・w0141・w0202・w0588・w0657・w1181・w1282)に別解 `accept` を足した。残りは人による意味・英文の確認。701〜800 は 2026-11-30 にスケジュールが作り、Claude が見直して訳を2語直した。後から追加した 501〜700 は、英検準1級の社会・医療・環境の語と TOEIC の実務語、700〜800 点向けの一般的なビジネス語など): Claude が知識から作成した(品詞ごとの意味 `senses` も同じ。20261123 に追加)(英検・TOEIC の公式リストではない)。2026-11-29 に 501〜700 を Claude が見直し、正解が2つになる・不自然な英文の8語を直した(w0515・0516・0565・0605・0617・0671・0677・0687)。**近い意味の語**は、穴埋めのヒント(頭文字と文字数)で多くは見分けられる(hinder/impede など)。ヒントも同じになる組(意味が重なり、頭文字と文字数が同じ)は900語で14組あり、2026-11-30 に例文を見直して、答えが2つになりうる implement/introduce・sparse・sluggish の例文を直した。hamper(hampered)と hinder は意味も長さも同じだったので、2026-11-30 に hinder の答えを原形(hinder。6文字)にして、ヒントの文字数で区別できるようにした。意味の誤りや不自然な英文がないかも、人が確かめる。直した語は `questions/wordbook/*.json` を編集すれば、次の起動で既存の単語帳にも反映される(版を上げる作業は不要)
- [ ] **cron-job.org で起動維持の ping を設定する**: 日本時間 6:00〜23:00 に10分ごと、`<バックエンドのURL>/health` に GET。GitHub Actions の定期実行は数時間遅れることがあり、停止を防げていなかった(実測で5〜8時間おき)。**設定済みのはずだが、2026-11-16〜19 の `keep-alive.yml` の実行(日本時間 9:47・16:27・21:21・20:11・11:19 など)ではほぼ毎回 `/health` の応答に約1分かかっており(=停止していた)、時間帯の中でも停止を防げていない。** cron-job.org のジョブが有効か(失敗が続くと自動で無効になる)、URL がバックエンド(`onrender.com`)の `/health` か、実行履歴が成功しているかを確認する
- [ ] **Render に `APP_ACCESS_KEY`(端末登録の合言葉)を設定し、3台を登録する**: 未設定だと URL を知っていれば誰でも API を使える(記録の混入・Gemini 枠の消費・管理画面の操作。2026-11-01 時点では未設定だったが、**2026-11-21 に設定済みを確認**: 端末の鍵なしで `/api/**` を呼ぶと 401)。設定後、各端末でアプリを開くと登録画面が出るので合言葉を入れる(端末ごとに1回)。3台登録したら、管理画面の「登録済みの端末」で心当たりのない端末がないか確認する
- [ ] **アクセスログの設定**: Render に `ACCESS_LOG_KEY`(推測されにくい長い文字列)を設定。GitHub の Actions secrets に `ACCESS_LOG_KEY`(同じ値)・`GMAIL_ADDRESS`・`GMAIL_APP_PASSWORD`(Google アカウントの2段階認証を有効にして発行するアプリパスワード)を登録し、Actions の「Weekly access report」を手動実行して届くか確認する

- [ ] **Render の Build Filters を `backend/**` にする(2026-11-26)**: Render の Web Service の Settings → Build & Deploy → Build Filters の Included Paths に `backend/**` を入れる。画面・docs だけの push で、サーバーの作り直しと再起動(約1分止まる)が起きなくなる。画面の「サーバーが別の版です」は、最後に `backend/` を変えたコミットと比べるように直してある
- [ ] **学習記録のバックアップの設定(2026-11-29 に実装)**: 週次の `weekly-backup.yml`(月曜 6:00 JST)が `GET /api/backup` を取得し、暗号化して Gmail に送る。本人の作業は3つ: (1) Render に `BACKUP_KEY` を設定し、GitHub の Secrets にも同じ値の `BACKUP_KEY` を登録する、(2) GitHub の Secrets に `BACKUP_PASSPHRASE`(暗号化のパスフレーズ。紛失すると復号できないので控えておく)を登録する、(3) Actions の「Weekly backup」を手動実行し、添付ファイルが届いて復号できるか確認する。送るのは学習記録の表(端末の合言葉のトークン `devices` と IP を含む `access_logs` は含めない)。復元の手順はまだ無い(必要になったら作る)

### 未対応(コード修正が必要)
- [ ] **Speaking の発音・抑揚・間の目安の精度が未確認**: 録音を Gemini に聞かせる方式で目安を出す(2026-11-29 に実装。参考値で、4観点の合計には入らない)。実際の試験官の判定と比べていないので、数回録音して目安が妥当か確かめる。英検の配点(ナレーション15・質疑応答5・アティチュード3)の目安も 2026-11-30 に足したが、これも実際の判定と比べていない
- [ ] **テストが不足**: 読解・リスニング・スピーキングの Controller の API テスト(`ReadingPracticeApiTests`・`ListeningApiTests`・`SpeakingApiTests`)と、読解・リスニングの画面のテスト(`ReadingPractice.test.tsx`・`Listening.test.tsx`)は 2026-12-05 に追加した。部品テストが無い主な画面は、模試(`Mock.tsx`。e2e で再開だけ確認)・英検の語彙(`Vocab.tsx`)・イディオムの4択(`IdiomChoice.tsx`)・MyPage の学習時間とスピーキング履歴の欄。e2e は 2026-11-30 から CI で動く
