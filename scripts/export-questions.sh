#!/usr/bin/env bash
# バックエンドの問題集(難易度・Part 2 の台本を含む)を、画面に同梱する
# frontend/src/generated/questions/*.json に書き出す。問題集を変えたら実行する
# (push.sh も自動で実行する。書き出し忘れは QuestionExportTests が CI で検出する)。
set -euo pipefail
ROOT=$(git rev-parse --show-toplevel)
cd "$ROOT/backend"
# Maven は src から消した問題集ファイルを target/classes から消さない。古い target が残っている環境で書き出すと、
# 削除済みの問題(例: 2026-12-07 に外したイディオム4択 594問の vocab-042〜052)が画面用の問題集に戻ってしまうため、
# 書き出しの前にコピー済みの問題集を消して、今の src からコピーし直させる。
rm -rf "$ROOT/backend/target/classes/questions"
GEMINI_API_KEY="${GEMINI_API_KEY:-dummy}" ./mvnw -q -B test -Dtest=QuestionExportTests,StoryExportTests,IdiomExportTests,MinimalPairExportTests,DictationExportTests,ParaphraseExportTests -Dexport.write=true \
  -Dsurefire.failIfNoSpecifiedTests=false
echo "exported: frontend/src/generated/questions/ frontend/src/generated/stories/ frontend/src/generated/idioms.json frontend/src/generated/minimalPairs.json frontend/src/generated/dictation.json frontend/src/generated/paraphrase.json"
