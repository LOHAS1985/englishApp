/** ヘッダーのメニューから、キー操作のヘルプ(KeyHelpDock)を開くための合図 */
export const OPEN_KEY_HELP = "englishApp:open-key-help";

export function openKeyHelp() {
  window.dispatchEvent(new Event(OPEN_KEY_HELP));
}
