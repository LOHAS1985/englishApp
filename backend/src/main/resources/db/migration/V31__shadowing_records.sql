-- シャドーイング(リスニングの音声に重ねて声に出す練習)の記録(2026-12-19)。1文につき1行。
-- 録音そのものは保存しない。ブラウザの音声認識で得た文字起こしと、英文との語の一致を残す
CREATE TABLE IF NOT EXISTS shadowing_records (
    id BIGSERIAL PRIMARY KEY,
    user_id BIGINT NOT NULL REFERENCES users(id),
    set_id VARCHAR(20) NOT NULL,
    sentence_index INTEGER NOT NULL,
    expected TEXT NOT NULL,
    spoken TEXT NOT NULL,
    correct_words INTEGER NOT NULL,
    total_words INTEGER NOT NULL,
    plays INTEGER NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_shadowing_records_user ON shadowing_records(user_id, created_at);
