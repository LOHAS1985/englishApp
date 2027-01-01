-- 利用者が辞書や一覧から追加したイディオム(2027-01-01)。同梱の一覧(questions/idioms)とは別に持つ。
-- 色と復習の状態は idiom_progress を共用する(idiom_id は 'u' + この表の id)
CREATE TABLE IF NOT EXISTS user_idioms (
    id BIGSERIAL PRIMARY KEY,
    user_id BIGINT NOT NULL,
    phrase VARCHAR(100) NOT NULL,
    meaning_ja VARCHAR(200) NOT NULL,
    example VARCHAR(300) NOT NULL DEFAULT '',
    example_ja VARCHAR(300) NOT NULL DEFAULT '',
    created_at TIMESTAMP NOT NULL,
    CONSTRAINT uq_user_idioms UNIQUE (user_id, phrase)
);
