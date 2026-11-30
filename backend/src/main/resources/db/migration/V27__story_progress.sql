-- 読書(物語)の読み進み(2026-11-30)。しおり(何話の何番目の段落)と、読み終えた話を物語ごとに持つ。
-- 端末が3台あるので、ブラウザではなくサーバーに置く
CREATE TABLE IF NOT EXISTS story_progress (
    id BIGSERIAL PRIMARY KEY,
    user_id BIGINT NOT NULL,
    story_id VARCHAR(20) NOT NULL,
    bookmark_part INTEGER NOT NULL,
    bookmark_paragraph INTEGER NOT NULL,
    completed_parts VARCHAR(200) NOT NULL DEFAULT '',
    updated_at TIMESTAMP NOT NULL,
    CONSTRAINT uq_story_progress UNIQUE (user_id, story_id)
);
