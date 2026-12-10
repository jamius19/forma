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
  loadTocMode,
  loadWidenPercent,
  saveDefaultTheme,
  saveDefaultWidth,
  saveTocMode,
  saveWidenPercent,
  THEMES,
  TOC_MODES,
  type TocMode,
  WIDEN_PERCENTS,
  type Width,
} from "../settings";
import { enhanceSelect } from "../select";
import { applyTheme, type ThemeChoice } from "../theme";

const select = document.querySelector<HTMLSelectElement>("#width")!;
const widen = document.querySelector<HTMLSelectElement>("#widen")!;
const theme = document.querySelector<HTMLSelectElement>("#theme")!;
const tocMode = document.querySelector<HTMLSelectElement>("#toc-mode")!;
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

for (const [key, label] of Object.entries(TOC_MODES)) {
  tocMode.add(new Option(label, key));
}
tocMode.value = await loadTocMode();

for (const each of [select, widen, theme, tocMode]) {
  enhanceSelect(each);
}

select.onchange = async () => {
  await saveDefaultWidth(select.value as Width);
  status.textContent = "Saved.";
};

widen.onchange = async () => {
  await saveWidenPercent(Number(widen.value));
  status.textContent = "Saved.";
};

tocMode.onchange = async () => {
  await saveTocMode(tocMode.value as TocMode);
  status.textContent = "Saved.";
};

theme.onchange = async () => {
  applyTheme(theme.value as ThemeChoice);
  await saveDefaultTheme(theme.value as ThemeChoice);
  status.textContent = "Saved.";
};
