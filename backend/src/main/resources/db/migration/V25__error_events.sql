-- サーバー側のエラーの記録(API の 5xx 応答、Gemini・DeepL の呼び出しの失敗)。週次のアクセスレポートに件数を出し、
-- ログを見なくても異常に気づけるようにする。IP や利用者の入力は保存しない。保存期間は access-log.retention-days(既定90日)
CREATE TABLE IF NOT EXISTS error_events (
    id BIGSERIAL PRIMARY KEY,
    created_at TIMESTAMP NOT NULL DEFAULT now(),
    source VARCHAR(40) NOT NULL,
    detail VARCHAR(255) NOT NULL,
    message VARCHAR(300)
);

CREATE INDEX IF NOT EXISTS idx_error_events_created_at ON error_events(created_at);
