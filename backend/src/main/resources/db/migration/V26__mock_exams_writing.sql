-- 英検準1級の模試(2026-11-30)。ライティング2題の合計点を残す(TOEIC の模試では null)。
-- 英検の模試では、listening_score / reading_score に正答率(%)を入れる(推定点の換算は無いため)
ALTER TABLE mock_exams ADD COLUMN IF NOT EXISTS writing_score INTEGER;
ALTER TABLE mock_exams ADD COLUMN IF NOT EXISTS writing_max INTEGER;
