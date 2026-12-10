/*
 * Author: Jamius Siam
 * Since: 08/12/2026
 */

import "../styles/base.css";
import "../styles/options.css";
import {
  fillWidthSelect,
  loadDefaultTheme,
  loadDefaultWidth,
  loadWidenPercent,
  saveDefaultTheme,
  saveDefaultWidth,
  saveWidenPercent,
  THEMES,
  WIDEN_PERCENTS,
  type Width,
} from "../settings";
import { applyTheme, type ThemeChoice } from "../theme";

const select = document.querySelector<HTMLSelectElement>("#width")!;
const widen = document.querySelector<HTMLSelectElement>("#widen")!;
const theme = document.querySelector<HTMLSelectElement>("#theme")!;
const status = document.querySelector<HTMLElement>("#status")!;

// This page uses the default theme too, so a change shows at once.
for (const [key, label] of Object.entries(THEMES)) {
  theme.add(new Option(label, key));
}
theme.value = await loadDefaultTheme();
applyTheme(theme.value as ThemeChoice);

fillWidthSelect(select, await loadDefaultWidth());

for (const percent of WIDEN_PERCENTS) {
  widen.add(new Option(`${percent}% wider`, String(percent)));
}
widen.value = String(await loadWidenPercent());

select.onchange = async () => {
  await saveDefaultWidth(select.value as Width);
  status.textContent = "Saved.";
};

widen.onchange = async () => {
  await saveWidenPercent(Number(widen.value));
  status.textContent = "Saved.";
};

theme.onchange = async () => {
  applyTheme(theme.value as ThemeChoice);
  await saveDefaultTheme(theme.value as ThemeChoice);
  status.textContent = "Saved.";
};
