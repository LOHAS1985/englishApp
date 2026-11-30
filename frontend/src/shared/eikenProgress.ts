import type { StatsSummary } from "../api/client";

/** 英検準1級の区分。type は学習ログの形式(study_logs.item_type) */
export interface EikenArea {
  key: string;
  label: string;
  stage: "一次" | "二次";
  types: string[];
  /** 正答率で見る(true)か、16点満点の採点の得点率で見る(false) */
  accuracy: boolean;
}

export const EIKEN_AREAS: EikenArea[] = [
  { key: "vocab", label: "語彙(大問1)", stage: "一次", types: ["vocab"], accuracy: true },
  { key: "reading", label: "長文(大問2・3)", stage: "一次", types: ["eiken-cloze", "eiken-long"], accuracy: true },
  { key: "writing", label: "ライティング", stage: "一次", types: ["eiken-opinion", "eiken-summary"], accuracy: false },
  {
    key: "listening",
    label: "リスニング",
    stage: "一次",
    types: ["eiken-part1", "eiken-part2", "eiken-part3"],
    accuracy: true,
  },
  { key: "interview", label: "面接", stage: "二次", types: ["eiken-interview-part"], accuracy: false },
];

/**
 * 合格の目安(%)。英検の合否は CSE スコアで決まり、正答率の公式の基準は無い。一次は各技能でおよそ7割、
 * 二次は 38点中 22点前後(約6割)が合格の目安とよく言われるので、それに合わせた仮の値(docs/learning-design.md)
 */
export const EIKEN_STAGE_TARGET_PERCENT: Record<EikenArea["stage"], number> = { 一次: 70, 二次: 60 };

/** 一次試験(模試の筆記・リスニング)の合格の目安(%) */
export const EIKEN_TARGET_PERCENT = EIKEN_STAGE_TARGET_PERCENT["一次"];

export interface EikenAreaProgress {
  area: EikenArea;
  /** 直近30日の正答率・得点率(%)。解いていなければ null */
  percent: number | null;
  /** 解いた設問の数(ライティング・面接は採点した回数) */
  answered: number;
  target: number;
}

/** 直近30日の学習記録(/api/stats/summary の types[].month)から、英検準1級の区分ごとの進み具合を出す */
export function eikenProgress(summary: StatsSummary): EikenAreaProgress[] {
  return EIKEN_AREAS.map((area) => {
    const rows = summary.types.filter((t) => area.types.includes(t.type));
    const correct = rows.reduce((sum, r) => sum + r.month.correct, 0);
    const total = rows.reduce((sum, r) => sum + r.month.total, 0);
    const answered = area.accuracy ? total : rows.reduce((sum, r) => sum + r.month.sessions, 0);
    return {
      area,
      percent: total === 0 ? null : Math.round((correct / total) * 100),
      answered,
      target: EIKEN_STAGE_TARGET_PERCENT[area.stage],
    };
  });
}
