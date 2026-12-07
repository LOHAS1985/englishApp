/** ホームの表示の切り替え(タブ)。URL の ?tab= に持たせ、問題画面から戻っても同じタブを開く */
export type HomeTab = "menu" | "count" | "week";

export const HOME_TABS: { id: HomeTab; label: string }[] = [
  { id: "menu", label: "学習メニュー" },
  { id: "count", label: "問題数" },
  { id: "week", label: "今週の学習" },
];

/** ?tab= の値からタブを決める。無い・不正な値は「学習メニュー」 */
export function parseHomeTab(value: string | null): HomeTab {
  return HOME_TABS.find((t) => t.id === value)?.id ?? "menu";
}
