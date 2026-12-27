// @vitest-environment jsdom
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fetchPracticeSet, submitPracticeAnswers, type QuestionSetView } from "../../api/client";
import PracticeSetPage from "./PracticeSetPage";

vi.mock("./Header", () => ({ default: () => null }));
vi.mock("../../api/client", () => ({ fetchPracticeSet: vi.fn(), submitPracticeAnswers: vi.fn() }));

const set = (id: string): QuestionSetView => ({
  id,
  type: "toeic-part3",
  title: id,
  passage: null,
  situation: null,
  graphic: null,
  image: null,
  questions: [{ question: `Question of ${id}`, choices: ["one", "two", "three", "four"] }],
  difficulty: 2,
  theme: null,
});

beforeEach(() => {
  vi.mocked(fetchPracticeSet).mockReset();
  vi.mocked(submitPracticeAnswers).mockReset().mockResolvedValue({
    score: 1,
    total: 1,
    results: [{ correct: true, selected: "A", answer: "A", explanation: "" }],
    script: null,
    translation: null,
  });
});
afterEach(cleanup);

describe("セット問題: 答えていない設問があっても解答できる", () => {
  it("分からない設問は空のまま解答でき、未回答の数を案内する(解答ボタンは最初から押せる)", async () => {
    const two = { ...set("l0003"), questions: [set("l0003").questions[0], { question: "Second question", choices: ["a1", "a2", "a3", "a4"] }] };
    vi.mocked(fetchPracticeSet).mockResolvedValueOnce(two).mockReturnValue(new Promise(() => {}));
    render(
      <MemoryRouter initialEntries={["/listening?type=toeic-part3"]}>
        <PracticeSetPage feature="listening" types={["toeic-part3"]} showTitle={false} renderMaterial={() => null} />
      </MemoryRouter>,
    );
    await screen.findByText("Q1. Question of l0003");
    const submit = screen.getByRole("button", { name: "解答する" }) as HTMLButtonElement;
    expect(submit.disabled).toBe(false);
    expect(screen.getByText("未回答の 2 問は、不正解として数えます")).toBeTruthy();

    await userEvent.click(screen.getByRole("button", { name: /one/ }));
    expect(screen.getByText("未回答の 1 問は、不正解として数えます")).toBeTruthy();
    await userEvent.click(submit);

    // 答えた設問は記号、答えていない設問は空の文字列で送る
    await waitFor(() => expect(submitPracticeAnswers).toHaveBeenCalled());
    const sent = vi.mocked(submitPracticeAnswers).mock.calls[0]?.[2] as string[];
    expect(sent).toHaveLength(2);
    expect(sent.filter((a) => a === "")).toHaveLength(1);
  });
});

describe("セット問題: 次のセットの先読み", () => {
  it("解答した時点で次のセットを選んで知らせ、「次の問題」では選び直さない", async () => {
    vi.mocked(fetchPracticeSet)
      .mockResolvedValueOnce(set("l0001"))
      .mockResolvedValueOnce(set("l0002"))
      .mockReturnValue(new Promise(() => {}));
    const onNextPicked = vi.fn();

    render(
      <MemoryRouter initialEntries={["/listening?type=toeic-part3"]}>
        <PracticeSetPage
          feature="listening"
          types={["toeic-part3"]}
          showTitle={false}
          renderMaterial={() => null}
          onNextPicked={onNextPicked}
        />
      </MemoryRouter>,
    );

    await screen.findByText("Q1. Question of l0001");
    // 解答する前は、次のセットを選ばない
    expect(fetchPracticeSet).toHaveBeenCalledTimes(1);

    await userEvent.click(screen.getByRole("button", { name: /one/ }));
    await userEvent.click(screen.getByRole("button", { name: "解答する" }));

    await waitFor(() => expect(onNextPicked).toHaveBeenCalledWith(expect.objectContaining({ id: "l0002" })));
    // 表示中のセットは候補から外している
    expect(vi.mocked(fetchPracticeSet).mock.calls[1]?.[2]).toBe("l0001");

    await userEvent.click(screen.getByRole("button", { name: /次の問題/ }));

    expect(await screen.findByText("Q1. Question of l0002")).toBeTruthy();
    expect(fetchPracticeSet).toHaveBeenCalledTimes(2);
  });
});

describe("セット問題: リスニングの台本", () => {
  it("採点結果は台本を待たずに出し、台本は遅れて届いたら付ける", async () => {
    vi.mocked(fetchPracticeSet).mockResolvedValueOnce(set("l0001")).mockReturnValue(new Promise(() => {}));

    render(
      <MemoryRouter initialEntries={["/listening?type=toeic-part3"]}>
        <PracticeSetPage
          feature="listening"
          types={["toeic-part3"]}
          showTitle={false}
          renderMaterial={() => null}
          renderAfterAnswer={(_, result) => (result.script ? <p>台本: {result.script}</p> : null)}
        />
      </MemoryRouter>,
    );

    await screen.findByText("Q1. Question of l0001");
    await userEvent.click(screen.getByRole("button", { name: /one/ }));
    await userEvent.click(screen.getByRole("button", { name: "解答する" }));

    // 台本はまだ届いていないが、採点結果は出る
    expect(await screen.findByText("1 / 1")).toBeTruthy();
    expect(screen.queryByText(/台本:/)).toBeNull();

    // 台本が届いたら、結果に付く
    const onReveal = vi.mocked(submitPracticeAnswers).mock.calls[0]?.[4];
    expect(onReveal).toBeTypeOf("function");
    act(() => onReveal?.({ script: "Man: Hello.", translation: "こんにちは" }));
    expect(await screen.findByText("台本: Man: Hello.")).toBeTruthy();
  });
});

describe("セット問題: 英検リスニングの設問文", () => {
  // 音声(台本)に設問が入っていないので、隠すと何を聞かれているか分からない
  for (const type of ["eiken-part1", "eiken-part2"]) {
    it(`${type} は解答する前から設問文を出す`, async () => {
      vi.mocked(fetchPracticeSet)
        .mockResolvedValueOnce({ ...set("l0001"), type })
        .mockReturnValue(new Promise(() => {}));

      render(
        <MemoryRouter initialEntries={[`/listening?type=${type}`]}>
          <PracticeSetPage feature="listening" types={[type]} showTitle={false} renderMaterial={() => null} />
        </MemoryRouter>,
      );

      expect(await screen.findByText("Q1. Question of l0001")).toBeTruthy();
      expect(screen.queryByText("No. 1")).toBeNull();
    });
  }
});

describe("セット問題: 写真の出典", () => {
  // 出典には写真のファイル名が入り、答えが分かってしまうので、解答するまで出さない
  it("写真は解答前から出し、出典は解答後にだけ出す", async () => {
    vi.mocked(fetchPracticeSet)
      .mockResolvedValueOnce({
        ...set("l0001"),
        image: { src: "listening/part1/l0001.jpg", credit: "Mechanic repairing car engine by X. CC0." },
      })
      .mockReturnValue(new Promise(() => {}));

    render(
      <MemoryRouter initialEntries={["/listening?type=toeic-part3"]}>
        <PracticeSetPage feature="listening" types={["toeic-part3"]} showTitle={false} renderMaterial={() => null} />
      </MemoryRouter>,
    );

    await screen.findByText("Q1. Question of l0001");
    expect(screen.getByAltText("問題の写真")).toBeTruthy();
    expect(screen.queryByText(/Mechanic repairing car engine/)).toBeNull();

    await userEvent.click(screen.getByRole("button", { name: /one/ }));
    await userEvent.click(screen.getByRole("button", { name: "解答する" }));

    expect(await screen.findByText(/Mechanic repairing car engine/)).toBeTruthy();
  });
});

describe("セット問題: 復習モード(?review=1)", () => {
  it("復習のとき、今日復習する設問を含むセットを頼む", async () => {
    vi.mocked(fetchPracticeSet).mockResolvedValueOnce(set("r0001")).mockReturnValue(new Promise(() => {}));

    render(
      <MemoryRouter initialEntries={["/reading/practice?type=toeic-part7&review=1"]}>
        <PracticeSetPage feature="reading" types={["toeic-part7"]} showTitle={false} renderMaterial={() => null} />
      </MemoryRouter>,
    );

    await screen.findByText("Q1. Question of r0001");
    expect(vi.mocked(fetchPracticeSet).mock.calls[0]?.[4]).toBe(true);
  });
});

describe("セット問題: ホームに戻るまでに出し切ったとき", () => {
  it("出し切ったことを知らせる(取得の失敗とは分ける)", async () => {
    const { ALL_SEEN_MESSAGE } = await import("../sessionSeen");
    vi.mocked(fetchPracticeSet).mockRejectedValueOnce(new Error(ALL_SEEN_MESSAGE));

    render(
      <MemoryRouter initialEntries={["/listening?type=eiken-part2"]}>
        <PracticeSetPage feature="listening" types={["eiken-part2"]} showTitle={false} renderMaterial={() => null} />
      </MemoryRouter>,
    );

    expect(await screen.findByText(ALL_SEEN_MESSAGE)).toBeTruthy();
    expect(screen.queryByText(/問題の取得に失敗しました/)).toBeNull();
  });
});

describe("セット問題: 時間制限モード", () => {
  const renderReading = () =>
    render(
      <MemoryRouter initialEntries={["/reading?type=eiken-long"]}>
        <PracticeSetPage
          feature="reading"
          types={["eiken-long"]}
          showTitle={false}
          timedSecondsPerQuestion={45}
          renderMaterial={() => null}
        />
      </MemoryRouter>,
    );

  beforeEach(() => {
    localStorage.clear();
  });

  it("初めはオフで、オンにすると設問数に応じた制限時間を出し、次に開いたときも残る", async () => {
    vi.mocked(fetchPracticeSet).mockResolvedValueOnce(set("r0001")).mockReturnValue(new Promise(() => {}));
    const first = renderReading();

    await screen.findByText("Q1. Question of r0001");
    expect(screen.queryByRole("timer")).toBeNull();

    await userEvent.click(screen.getByRole("button", { name: /時間制限モード: オフ/ }));
    // 設問 1 問 × 45 秒
    expect(screen.getByRole("timer").textContent).toContain("残り 0:45");
    expect(localStorage.getItem("practiceTimedMode")).toBe("1");

    first.unmount();
    vi.mocked(fetchPracticeSet).mockResolvedValueOnce(set("r0002")).mockReturnValue(new Promise(() => {}));
    renderReading();
    await screen.findByText("Q1. Question of r0002");
    expect(screen.getByRole("timer")).toBeTruthy();
  });

  it("解答後は、かかった時間と制限時間を出す(制限を過ぎても解答はできる)", async () => {
    vi.mocked(fetchPracticeSet).mockResolvedValueOnce(set("r0001")).mockReturnValue(new Promise(() => {}));
    localStorage.setItem("practiceTimedMode", "1");
    renderReading();

    await screen.findByText("Q1. Question of r0001");
    await userEvent.click(screen.getByRole("button", { name: /one/ }));
    await userEvent.click(screen.getByRole("button", { name: "解答する" }));

    expect(await screen.findByText(/解答まで .*制限 0:45内/)).toBeTruthy();
    expect(screen.queryByRole("timer")).toBeNull();
  });
});

describe("セット問題: 終了する", () => {
  it("解答する前は出さず、解答した後に「次の問題」の隣に出す", async () => {
    vi.mocked(fetchPracticeSet).mockResolvedValueOnce(set("r0001")).mockReturnValue(new Promise(() => {}));
    render(
      <MemoryRouter initialEntries={["/reading/practice?type=toeic-part3"]}>
        <PracticeSetPage feature="reading" types={["toeic-part3"]} showTitle={false} renderMaterial={() => null} />
      </MemoryRouter>,
    );

    await screen.findByText("Q1. Question of r0001");
    expect(screen.queryByRole("button", { name: "終了する" })).toBeNull();

    await userEvent.click(screen.getByRole("button", { name: /one/ }));
    await userEvent.click(screen.getByRole("button", { name: "解答する" }));

    const end = await screen.findByRole("button", { name: "終了する" });
    expect(end.parentElement).toBe(screen.getByRole("button", { name: "次の問題" }).parentElement);
  });
});
