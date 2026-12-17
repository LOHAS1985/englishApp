-- ディクテーション(1文ずつの書き取り)の解答(2026-12-14)。1文につき1行。書き取った文から聞き取れなかった語を数える
CREATE TABLE IF NOT EXISTS dictation_records (
    id BIGSERIAL PRIMARY KEY,
    user_id BIGINT NOT NULL REFERENCES users(id),
    set_id VARCHAR(20) NOT NULL,
    sentence_index INTEGER NOT NULL,
    expected TEXT NOT NULL,
    typed TEXT NOT NULL,
    correct_words INTEGER NOT NULL,
    total_words INTEGER NOT NULL,
    plays INTEGER NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_dictation_records_user ON dictation_records(user_id, created_at);
