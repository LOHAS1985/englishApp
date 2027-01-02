-- 利用者が「重要語句」に指定したイディオム(2027-01-02)。単語帳(V34)と同じ扱い
ALTER TABLE idiom_progress ADD COLUMN IF NOT EXISTS important BOOLEAN NOT NULL DEFAULT FALSE;
