-- 語彙のイディオム4択(v1065〜v1658)を問題集から削除したので、復習リストに残った分を消す
-- (問題が無いまま「今日の復習」に数えられ、復習モードで出題できなくなるため)。ID は v + 4桁なので文字列の範囲で足りる
DELETE FROM review_items WHERE feature = 'vocab' AND item_id >= 'v1065' AND item_id <= 'v1658';
