/*
 * Author: Jamius Siam
 * Since: 08/12/2026
 */

import "../styles/base.css";
import "../styles/markdown.css";
import "../styles/code.css";
import "../styles/viewer.css";
import { ArrowUpRight } from "lucide";
import { assetUrl, getLocal } from "../platform/ext";
import {
  loadDefaultTheme,
  loadDefaultWidth,
  loadTocMode,
  loadWidenPercent,
  WIDTHS,
  type Width,
} from "../settings";
import { applyTheme } from "../theme";
import { element, icon } from "../ui";
import { renderMarkdown } from "./render";
import { addTableControls } from "./tables";
import { addCodeCopy } from "./code";
import { createFind } from "./find";
import { createQuickSearch } from "./quick-search";
import { createToc } from "./toc";
import { createToolbar } from "./toolbar";

function setWidth(width: Width): void {
  document.documentElement.style.setProperty("--lm-width", WIDTHS[width].css);
}

function safeDecode(text: string): string {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
}

function documentTitle(article: HTMLElement): string {
  const heading = article.querySelector("h1")?.textContent?.trim();
  return heading || safeDecode(location.pathname.split("/").pop() ?? "");
}

// Replaces any favicon the page has with the extension icon.
function setFavicon(): void {
  document.querySelectorAll("link[rel~='icon']").forEach((link) => link.remove());
  const link = document.createElement("link");
  link.rel = "icon";
  link.href = assetUrl("icons/icon-32.png");
  document.head.append(link);
}

// The browser cannot scroll to #fragment on load, because the target is rendered later.
function scrollToHash(): void {
  if (location.hash) {
    document.getElementById(safeDecode(location.hash.slice(1)))?.scrollIntoView();
  }
}

// Marks absolute http(s) links with an arrow icon, like the blog does.
function markExternalLinks(article: HTMLElement): void {
  for (const link of article.querySelectorAll("a[href]")) {
    if (/^https?:\/\//.test(link.getAttribute("href")!) && !link.querySelector("img")) {
      link.classList.add("lm-external");
      link.append(icon(ArrowUpRight));
    }
  }
}

export async function start(): Promise<void> {
  // Chrome and Firefox show a plain text file as <body><pre>text</pre></body>.
  const source =
    document.querySelector("body > pre")?.textContent ??
    document.body.textContent ??
    "";
  const [
    width,
    widenPercent,
    theme,
    tocMode,
    { toolbarCollapsed, tocCollapsed, tocWidth, tocDepth, tocDrawerWidth },
  ] = await Promise.all([
    loadDefaultWidth(),
    loadWidenPercent(),
    loadDefaultTheme(),
    loadTocMode(),
    getLocal({
      toolbarCollapsed: false,
      tocCollapsed: false,
      tocWidth: 0,
      tocDepth: 0,
      tocDrawerWidth: 0,
    }),
  ]);

  const article = element("article", "lm-markdown");
  renderMarkdown(source, article);
  addTableControls(article);
  addCodeCopy(article);
  markExternalLinks(article);

  const raw = element("pre", "lm-raw");
  raw.textContent = source;
  raw.hidden = true;

  const page = element("main", "lm-page");
  page.append(article, raw);
  const toc = createToc(
    article,
    tocCollapsed,
    tocWidth,
    tocDepth,
    tocMode === "drawer",
    tocDrawerWidth,
  );
  const find = createFind(() => (raw.hidden ? article : raw));
  const quickSearch = createQuickSearch(article);

  // Relative links and images resolve against the document URL on their own, since the
  // rendered markdown lives in the original document.
  let mermaidModule: typeof import("./mermaid") | undefined;
  const onThemeChange = () => mermaidModule?.redrawDiagrams();

  const toolbar = createToolbar({
    width,
    theme,
    collapsed: toolbarCollapsed,
    onWidth: setWidth,
    onTheme: (theme) => applyTheme(theme, onThemeChange),
    onRaw: (showRaw) => {
      article.hidden = showRaw;
      raw.hidden = !showRaw;
      toc?.setHidden(showRaw);
      find.refresh();
    },
  });

  document.title = documentTitle(article);
  setFavicon();
  setWidth(width);
  document.documentElement.style.setProperty("--lm-widen", String(widenPercent / 100));
  applyTheme(theme, onThemeChange);
  document.body.replaceChildren(...(toc ? [toc.element] : []), page, toolbar, find.element, quickSearch);
  scrollToHash();
  let userScrolled = false;
  for (const type of ["wheel", "touchstart", "keydown", "pointerdown"]) {
    addEventListener(type, () => (userScrolled = true), { once: true, passive: true });
  }

  // Math and diagrams load lazily. A failure in one is logged; the rest of the page still
  // gets the TOC labels and the scroll below. The TOC relabels math headings before the
  // (slower) diagrams render.
  try {
    if (article.querySelector(".math")) {
      (await import("./math")).typesetMath(article);
    }
  } catch (error) {
    console.error("Forma: math failed", error);
  }
  toc?.refresh();
  try {
    if (article.querySelector("div.mermaid")) {
      mermaidModule = await import("./mermaid");
      await mermaidModule.renderDiagrams(article);
    }
  } catch (error) {
    console.error("Forma: diagrams failed", error);
  }

  // Math and diagrams change the layout. Scroll again unless the user scrolled meanwhile.
  if (!userScrolled) {
    scrollToHash();
  }
  toc?.refresh();
}
