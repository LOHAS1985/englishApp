-- 利用者が「重要語句」に指定した語(2027-01-02)。色(覚え具合)とは別の印で、重要語句だけを出題するのに使う
ALTER TABLE wordbook_words ADD COLUMN IF NOT EXISTS important BOOLEAN NOT NULL DEFAULT FALSE;
