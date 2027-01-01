-- 利用者が英語だけを入れるイディオムの追加候補(2027-01-01)。夜間の「イディオムの追加」が確かめて一覧に足す(docs/idiom-candidates.md)
CREATE TABLE IF NOT EXISTS idiom_candidates (
    id BIGSERIAL PRIMARY KEY,
    user_id BIGINT NOT NULL,
    phrase VARCHAR(100) NOT NULL,
    created_at TIMESTAMP NOT NULL,
    CONSTRAINT uq_idiom_candidates UNIQUE (user_id, phrase)
);
