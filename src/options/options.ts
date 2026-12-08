/*
 * Author: Jamius Siam
 * Since: 08/12/2026
 */

import "../styles/base.css";
import "../styles/options.css";
import {
  fillWidthSelect,
  loadDefaultWidth,
  loadWidenPercent,
  saveDefaultWidth,
  saveWidenPercent,
  WIDEN_PERCENTS,
  type Width,
} from "../settings";
import { applyTheme } from "../theme";

applyTheme("system");

const select = document.querySelector<HTMLSelectElement>("#width")!;
const widen = document.querySelector<HTMLSelectElement>("#widen")!;
const status = document.querySelector<HTMLElement>("#status")!;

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
