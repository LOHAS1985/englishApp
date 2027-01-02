-- 単語帳に入っていたイディオムをイディオムに移すとき(2027-01-02。WordbookIdiomMove)、単語帳から消した行の控え
CREATE TABLE IF NOT EXISTS wordbook_moved_words (
    id BIGSERIAL PRIMARY KEY,
    user_id BIGINT NOT NULL,
    word VARCHAR(60) NOT NULL,
    idiom_id VARCHAR(20) NOT NULL,
    meaning_ja TEXT,
    example_en TEXT,
    example_answer VARCHAR(60),
    example_ja TEXT,
    color VARCHAR(10) NOT NULL,
    important BOOLEAN NOT NULL,
    times_asked INTEGER NOT NULL,
    times_correct INTEGER NOT NULL,
    review_stage INTEGER,
    next_due_date DATE,
    last_asked_at TIMESTAMP,
    created_at TIMESTAMP NOT NULL,
    moved_at TIMESTAMP NOT NULL
);
