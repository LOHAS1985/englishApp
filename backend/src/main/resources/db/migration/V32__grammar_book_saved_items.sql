-- 文法の教科書で保存した項目(2026-12-31)。スマホと PC で同じ一覧が見えるようにサーバーに置く。
-- 項目には ID が無いので、章・節の ID と見出しで指す(項目を足したり並べ替えたりしても、保存がずれない)
CREATE TABLE IF NOT EXISTS grammar_book_saved_items (
    id BIGSERIAL PRIMARY KEY,
    user_id BIGINT NOT NULL,
    chapter_id VARCHAR(40) NOT NULL,
    section_id VARCHAR(60) NOT NULL,
    heading VARCHAR(200) NOT NULL,
    created_at TIMESTAMP NOT NULL,
    CONSTRAINT uq_grammar_book_saved UNIQUE (user_id, chapter_id, section_id, heading)
);
