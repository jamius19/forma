/*
 * Author: Jamius Siam
 * Since: 08/12/2026
 */

export type ThemeChoice = "system" | "light" | "dark";

const media = matchMedia("(prefers-color-scheme: dark)");

// Sets data-theme on <html> and follows the OS while the choice is "system".
// onChange runs after every effective change (used to re-render Mermaid).
export function applyTheme(choice: ThemeChoice, onChange?: () => void): void {
  const update = () => {
    const dark = choice === "dark" || (choice === "system" && media.matches);
    const theme = dark ? "dark" : "light";
    if (document.documentElement.dataset.theme !== theme) {
      document.documentElement.dataset.theme = theme;
      onChange?.();
    }
  };
  media.onchange = update;
  update();
}

export function currentTheme(): "light" | "dark" {
  return document.documentElement.dataset.theme === "dark" ? "dark" : "light";
}
