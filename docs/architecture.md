# 構成図(ディレクトリ・フォルダ)

CLAUDE.md の「4. ディレクトリ構成と配置ルール」の図。配置の決まりは CLAUDE.md に残す。

```
backend/src/main/java/com/example/backend/
├── config/      Security, CORS, フィルタなど横断設定
├── user/        User エンティティ
├── writing/     ライティング
├── reading/     リーディング
├── listening/   リスニング
├── speaking/    スピーキング
├── grammar/     文法
├── vocab/       語彙(問題集の4択)
└── wordbook/    単語帳(4択・穴埋め・色・読解からの登録・訳の調査)

frontend/src/
├── api/             バックエンド呼び出し(機能ごとのファイル。client.ts は再エクスポート)
├── features/<技能>/  技能ごとの画面・コンポーネント・ロジック
├── pages/           機能横断の画面(Home, MyPage, Admin)
└── shared/          共通コンポーネント・context
```
