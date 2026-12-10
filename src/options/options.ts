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
import { getLocal, setLocal } from "../platform/ext";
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

// Search by meaning: the switch turns it on; the model downloads with the button. It is used
// only when both are done (semanticSearch and semanticModelReady in storage.local).
const semantic = document.querySelector<HTMLInputElement>("#semantic")!;
const model = document.querySelector<HTMLElement>("#model")!;
const modelStatus = document.querySelector<HTMLElement>("#model-status")!;
const modelDownload = document.querySelector<HTMLButtonElement>("#model-download")!;
const modelRemove = document.querySelector<HTMLButtonElement>("#model-remove")!;
const modelProgress = document.querySelector<HTMLProgressElement>("#model-progress")!;
const MB = (bytes: number) => Math.round(bytes / 1e6);

const showModel = (ready: boolean) => {
  modelStatus.textContent = ready ? "Model downloaded." : "Model not downloaded (about 50 MB).";
  modelDownload.hidden = ready;
  modelRemove.hidden = !ready;
};

const checkModel = async () => {
  const { isDownloaded } = await import("../embed/model");
  const ready = await isDownloaded();
  await setLocal({ semanticModelReady: ready });
  showModel(ready);
};

semantic.checked = (await getLocal({ semanticSearch: false })).semanticSearch;
model.hidden = !semantic.checked;
if (semantic.checked) {
  await checkModel();
}

semantic.onchange = async () => {
  await setLocal({ semanticSearch: semantic.checked });
  model.hidden = !semantic.checked;
  status.textContent = "Saved.";
  if (semantic.checked) {
    await checkModel();
  }
};

modelDownload.onclick = async () => {
  modelDownload.disabled = true;
  modelProgress.hidden = false;
  modelProgress.value = 0;
  const files = new Map<string, { loaded: number; total: number }>();
  try {
    const { download } = await import("../embed/model");
    await download((file, progress) => {
      files.set(file, progress);
      const loaded = [...files.values()].reduce((sum, each) => sum + each.loaded, 0);
      const total = [...files.values()].reduce((sum, each) => sum + each.total, 0);
      modelProgress.value = total ? loaded / total : 0;
      modelStatus.textContent = `Downloading… ${MB(loaded)} of ${MB(total)} MB`;
    });
    await setLocal({ semanticModelReady: true });
    showModel(true);
  } catch (error) {
    console.error("Forma: model download failed", error);
    modelStatus.textContent = `Download failed: ${String(error)}`;
  } finally {
    modelDownload.disabled = false;
    modelProgress.hidden = true;
  }
};

modelRemove.onclick = async () => {
  const { remove } = await import("../embed/model");
  await remove();
  await setLocal({ semanticModelReady: false });
  showModel(false);
};

theme.onchange = async () => {
  applyTheme(theme.value as ThemeChoice);
  await saveDefaultTheme(theme.value as ThemeChoice);
  status.textContent = "Saved.";
};
