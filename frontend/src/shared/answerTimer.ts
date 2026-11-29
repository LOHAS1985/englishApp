/**
 * 解答時間の計測。問題を出してから解答するまでの時間を、学習時間として記録するために使う。
 *
 * - 画面(タブ)を隠している間は数えない(別のアプリやタブを見ている時間を加算しない)。
 * - 1問あたりの上限を決め、それを超えた分は数えない(席を外したままでも大きな値にならない)。
 */

/** 選択式の1問あたりの上限(秒)。練習セットは、問題の数だけ掛ける */
export const CHOICE_SECONDS_LIMIT = 180;
/** スピーキングの1問あたりの上限(秒)。録音の時間を含む */
export const SPEAKING_SECONDS_LIMIT = 300;
/** ライティングの1問(1つの答案)あたりの上限(秒) */
export const WRITING_SECONDS_LIMIT = 30 * 60;

export interface AnswerTimerOptions {
  /** 上限(秒)。問題が複数あるセットは、問題の数 × 1問あたりの上限 */
  limitSeconds: number;
  /** 時刻の取得(テストで差し替える) */
  now?: () => number;
  /** タブの表示状態を見る文書(テストで差し替える)。無ければ計測を止めない */
  doc?: Pick<Document, "hidden" | "addEventListener" | "removeEventListener">;
}

/** 表示されている間の解答時間を数える。開始したら stop() で終え、秒数を受け取る */
export class AnswerTimer {
  private activeMs = 0;
  private runningSince: number | null;
  private readonly now: () => number;
  private readonly doc: AnswerTimerOptions["doc"];
  private readonly limitSeconds: number;
  private readonly onVisibilityChange = () => {
    if (this.doc?.hidden) {
      this.pause();
    } else {
      this.resume();
    }
  };

  constructor(options: AnswerTimerOptions) {
    this.limitSeconds = options.limitSeconds;
    this.now = options.now ?? Date.now;
    this.doc = options.doc ?? (typeof document !== "undefined" ? document : undefined);
    this.runningSince = this.now();
    this.doc?.addEventListener("visibilitychange", this.onVisibilityChange);
  }

  /** 画面を隠したとき、計測を止める */
  pause(): void {
    if (this.runningSince === null) return;
    this.activeMs += this.now() - this.runningSince;
    this.runningSince = null;
  }

  /** 画面を見直したとき、計測を再開する */
  resume(): void {
    if (this.runningSince === null) this.runningSince = this.now();
  }

  /** 今までに数えた秒数(上限まで)。計測は続く */
  seconds(): number {
    const running = this.runningSince === null ? 0 : this.now() - this.runningSince;
    return Math.min(Math.round((this.activeMs + running) / 1000), this.limitSeconds);
  }

  /** 計測を終えて秒数を返す。監視を外すので、二度目以降は同じ値を返す */
  stop(): number {
    const result = this.seconds();
    this.pause();
    this.doc?.removeEventListener("visibilitychange", this.onVisibilityChange);
    return result;
  }
}
