import { Keyboard } from "react-native";

/**
 * Hides the keyboard and resolves once it's gone (at most `maxMs`). Use before leaving a
 * screen that had the keyboard open, so the screen underneath doesn't jump while the
 * keyboard slides away during the transition.
 */
export function dismissKeyboard(maxMs = 300): Promise<void> {
  if (!Keyboard.isVisible()) return Promise.resolve();
  return new Promise((resolve) => {
    const sub = Keyboard.addListener("keyboardDidHide", finish);
    const timer = setTimeout(finish, maxMs);
    function finish() {
      sub.remove();
      clearTimeout(timer);
      resolve();
    }
    Keyboard.dismiss();
  });
}
