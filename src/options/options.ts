/*
 * Author: Jamius Siam
 * Since: 08/12/2026
 */

import "../styles/base.css";
import "../styles/options.css";
import { fillWidthSelect, loadDefaultWidth, saveDefaultWidth, type Width } from "../settings";
import { applyTheme } from "../theme";

applyTheme("system");

const select = document.querySelector<HTMLSelectElement>("#width")!;
const status = document.querySelector<HTMLElement>("#status")!;

fillWidthSelect(select, await loadDefaultWidth());

select.onchange = async () => {
  await saveDefaultWidth(select.value as Width);
  status.textContent = "Saved.";
};
