-- イディオムの色(無色・赤・黄・青)と復習の状態(2026-12-06)。単語帳の単語と同じ考え方で、端末が3台あるのでサーバーに置く
CREATE TABLE IF NOT EXISTS idiom_progress (
    id BIGSERIAL PRIMARY KEY,
    user_id BIGINT NOT NULL,
    idiom_id VARCHAR(20) NOT NULL,
    color VARCHAR(10) NOT NULL DEFAULT 'NONE',
    times_asked INTEGER NOT NULL DEFAULT 0,
    times_correct INTEGER NOT NULL DEFAULT 0,
    review_stage INTEGER,
    next_due_date DATE,
    last_asked_at TIMESTAMP,
    updated_at TIMESTAMP NOT NULL,
    CONSTRAINT uq_idiom_progress UNIQUE (user_id, idiom_id)
);
