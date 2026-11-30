import type { Page } from "@playwright/test";

/**
 * バックエンドの代わりに /api/** を固定データで返す。サーバーの起動待ちも端末登録も要らない。
 * キーは "メソッド パス"(例: "POST /api/speaking/score")。値は返す JSON。
 * 定義していない GET は 404、定義していない POST などは空のオブジェクトで成功させる(解答の送信待ちなど)。
 */
export async function mockApi(page: Page, handlers: Record<string, unknown> = {}) {
  // 画面の読み込み(/englishApp/src/api/... のモジュール)を巻き込まないよう、パスの先頭が /api/ のものだけを対象にする
  await page.route(
    (url) => url.pathname === "/health",
    (route) => route.fulfill({ status: 200, body: "ok" }),
  );
  await page.route(
    (url) => url.pathname.startsWith("/api/"),
    (route) => {
      const request = route.request();
      const key = `${request.method()} ${new URL(request.url()).pathname}`;
      if (key in handlers) return route.fulfill({ json: handlers[key] });
      if (request.method() === "GET") return route.fulfill({ status: 404, json: { message: "mock: 未定義" } });
      return route.fulfill({ json: {} });
    },
  );
}

/** 画面ごとの固定データ */
export const FIXTURES = {
  writingQuestion: {
    id: "w9999",
    type: "opinion",
    prompt: "Write an essay on the given TOPIC.",
    topic: "Should cities ban cars from their centers?",
    points: ["Cost", "Health", "Safety", "Convenience"],
    passage: null,
    minWords: 120,
    maxWords: 150,
    theme: "環境・エネルギー",
  },
  speakingSet: {
    id: "s9999",
    title: "A Day at the Park",
    instruction: "Tell the story in the four pictures.",
    firstSentence: "One sunny morning, a family went to the park.",
    scenes: ["Scene 1", "Scene 2", "Scene 3", "Scene 4"],
    narrationSample: "One sunny morning, a family went to the park...",
    questions: [
      { no: 2, question: "Question two?", sampleAnswer: "Answer two." },
      { no: 3, question: "Question three?", sampleAnswer: "Answer three." },
      { no: 4, question: "Question four?", sampleAnswer: "Answer four." },
    ],
  },
  speakingScore: {
    content: { score: 3, feedback: "内容はおおむね良いです。" },
    structure: { score: 3, feedback: "構成は自然です。" },
    vocabulary: { score: 3, feedback: "語彙は適切です。" },
    grammar: { score: 3, feedback: "文法は正確です。" },
    betterAnswer: "One sunny morning, a family went to the park.",
    total: 12,
    official: { score: 4, max: 5, feedback: "質問に直接答えています。" },
    attitude: { score: 2, feedback: "落ち着いて答えています。" },
  },
  eikenMockExam: {
    exam: "eiken",
    sections: [
      {
        skill: "reading",
        minutes: 90,
        items: [
          {
            feature: "vocab",
            id: "v9999",
            type: "vocab",
            title: null,
            passage: "The company decided to ____ the old system.",
            situation: null,
            graphic: null,
            questions: [{ question: "", choices: ["replace", "repeat", "repair", "reply"] }],
          },
          {
            feature: "writing",
            id: "w9998",
            type: "eiken-summary",
            title: "Plastic-free supermarkets",
            passage: "Some supermarkets have stopped using plastic packaging.",
            situation: "Read the article below and summarize it in your own words as far as possible in English. Suggested length: 60–70 words.",
            graphic: null,
            questions: [{ question: "", choices: [] }],
          },
          {
            feature: "writing",
            id: "w9997",
            type: "eiken-opinion",
            title: "Should cities ban cars from their centers?",
            passage: null,
            situation: "Write an essay on the given TOPIC.\nPOINTS: Cost, Health, Safety, Convenience",
            graphic: null,
            questions: [{ question: "", choices: [] }],
          },
        ],
      },
      {
        skill: "listening",
        minutes: 30,
        items: [
          {
            feature: "listening",
            id: "l9998",
            type: "eiken-part1",
            title: null,
            passage: null,
            situation: null,
            graphic: null,
            questions: [{ question: "What will the man do?", choices: ["Call", "Wait", "Leave", "Pay"] }],
          },
        ],
      },
    ],
  },
  eikenMockResult: {
    id: 1,
    exam: "eiken",
    listening: { skill: "listening", correct: 1, total: 1, estimated: 100, target: 70, seconds: 60 },
    reading: { skill: "reading", correct: 1, total: 1, estimated: 100, target: 70, seconds: 600 },
    estimatedTotal: 100,
    targetTotal: 70,
    parts: [{ type: "vocab", correct: 1, total: 1 }, { type: "eiken-part1", correct: 1, total: 1 }],
    writing: [
      { type: "eiken-summary", title: "Plastic-free supermarkets", score: 12, max: 16, scored: true, note: null },
      { type: "eiken-opinion", title: "Should cities ban cars from their centers?", score: 0, max: 16, scored: false, note: "AI が採点できませんでした" },
    ],
  },
  mockExam: {
    sections: [
      {
        skill: "listening",
        minutes: 45,
        items: [
          {
            feature: "listening",
            id: "l9999",
            type: "toeic-part3",
            title: null,
            passage: null,
            situation: null,
            graphic: null,
            questions: [{ question: "What are they discussing?", choices: ["A plan", "A menu", "A price", "A map"] }],
          },
        ],
      },
      {
        skill: "reading",
        minutes: 75,
        items: [
          {
            feature: "grammar",
            id: "g9999",
            type: "toeic-part5",
            title: null,
            passage: null,
            situation: null,
            graphic: null,
            questions: [{ question: "She ____ to work.", choices: ["go", "goes", "going", "gone"] }],
          },
        ],
      },
    ],
  },
} as const;
