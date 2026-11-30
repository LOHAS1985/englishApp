import { useCallback } from "react";
import { useSearchParams } from "react-router-dom";
import { fetchVocabQuestion, submitVocabAnswer } from "../../api/client";
import ChoiceQuiz from "../../shared/components/ChoiceQuiz";
import { levelFromParams } from "../../shared/level";

export default function Vocab() {
  const [searchParams] = useSearchParams();
  // ?review=1 のときは、間違えた問題のうち復習日になったものだけを出す
  const review = searchParams.get("review") === "1";
  // 難易度はホームで問題を解く前に選ぶ(?level=1〜3。無ければ正答率に合わせて自動)
  const level = levelFromParams(searchParams);
  // ?topic=idiom のときは、イディオムの問題だけを出す(イディオムの一覧から入る)
  const topic = searchParams.get("topic") === "idiom" ? "idiom" : undefined;
  const fetchQuestion = useCallback(
    (exclude?: string | null) => fetchVocabQuestion(exclude, review, level, topic),
    [review, level, topic],
  );
  // イディオムは複数語なので、単語帳に追加するボタンは出さない
  return <ChoiceQuiz fetchQuestion={fetchQuestion} submitAnswer={submitVocabAnswer} wordbookAdd={!topic} />;
}
