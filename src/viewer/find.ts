/*
 * Author: Jamius Siam
 * Since: 10/12/2026
 */

import { ChevronDown, ChevronUp, X } from "lucide";
import { element, iconButton } from "../ui";

// Elements whose text is not shown, or is not page content: KaTeX's MathML copy, Mermaid's
// SVG and the table and diagram buttons.
export const SKIP = "script, style, .katex-mathml, svg, button";

// Elements that end a line, so a match never runs from one block into the next.
const BLOCK = "p, li, h1, h2, h3, h4, h5, h6, td, th, pre, blockquote, dt, dd, figcaption, div";

// Ranges of the case-insensitive pattern in root's visible text. A match may cross inline
// elements ("foo **bar**") but not blocks.
export function findRanges(root: HTMLElement, pattern: RegExp): Range[] {
  const nodes: [node: Text, start: number][] = [];
  let text = "";
  let block: Element | null = null;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode() as Text | null; node; node = walker.nextNode() as Text | null) {
    const parent = node.parentElement!;
    if (parent.closest(SKIP) || parent.checkVisibility?.() === false) {
      continue;
    }
    const nodeBlock = parent.closest(BLOCK);
    if (nodeBlock !== block) {
      text += "\n";
      block = nodeBlock;
    }
    nodes.push([node, text.length]);
    text += node.data;
  }

  // Text node and offset of a position in the joined text.
  let index = 0;
  const locate = (position: number, end: boolean): [Text, number] => {
    while (
      index < nodes.length - 1 &&
      (end ? nodes[index + 1][1] < position : nodes[index + 1][1] <= position)
    ) {
      index++;
    }
    const [node, start] = nodes[index];
    return [node, Math.min(position - start, node.data.length)];
  };

  const ranges: Range[] = [];
  const global = new RegExp(pattern.source, `${pattern.flags.replace("g", "")}g`);
  for (const match of text.matchAll(global)) {
    if (!match[0].trim()) {
      continue;
    }
    const range = document.createRange();
    range.setStart(...locate(match.index, false));
    range.setEnd(...locate(match.index + match[0].length, true));
    ranges.push(range);
  }
  return ranges;
}

export interface Find {
  element: HTMLElement;
  // Searches again, after the shown content changed (raw view).
  refresh: () => void;
}

// Find bar under the toolbar, opened with Ctrl+F in place of the browser's find. Searches the
// shown content by a case-insensitive regular expression. Enter and Shift+Enter move between
// matches, Esc closes.
export function createFind(getRoot: () => HTMLElement): Find {
  const bar = element("div", "lm-find");
  bar.setAttribute("role", "search");
  const input = element("input", "lm-find-input");
  input.type = "search";
  input.placeholder = "Find (regex)";
  input.setAttribute("aria-label", "Find in page, regular expression");
  const count = element("span", "lm-find-count");
  count.setAttribute("aria-live", "polite");
  const previous = iconButton(ChevronUp, "Previous match (Shift+Enter)");
  const next = iconButton(ChevronDown, "Next match (Enter)");
  const close = iconButton(X, "Close (Esc)");
  bar.append(input, count, previous, next, close);

  const all = new Highlight();
  const current = new Highlight();
  CSS.highlights.set("lm-find", all);
  CSS.highlights.set("lm-find-current", current);

  let open = false;
  let ranges: Range[] = [];
  let active = -1;

  const show = (index: number) => {
    active = ranges.length ? (index + ranges.length) % ranges.length : -1;
    current.clear();
    if (active >= 0) {
      const range = ranges[active];
      current.add(range);
      const { top, bottom } = range.getBoundingClientRect();
      if (top < 0 || bottom > innerHeight) {
        scrollBy({ top: (top + bottom - innerHeight) / 2 });
      }
    }
    count.textContent = input.value ? `${active + 1}/${ranges.length}` : "";
  };

  // An invalid pattern finds nothing and turns the text red.
  const search = () => {
    let pattern: RegExp | undefined;
    let invalid = false;
    try {
      pattern = input.value ? new RegExp(input.value, "i") : undefined;
    } catch {
      invalid = true;
    }
    input.setAttribute("aria-invalid", String(invalid));
    ranges = pattern ? findRanges(getRoot(), pattern) : [];
    all.clear();
    ranges.forEach((range) => all.add(range));
    // The first match at or below the top of the window.
    const below = ranges.findIndex((range) => range.getBoundingClientRect().bottom >= 0);
    show(below < 0 ? 0 : below);
  };

  // Closed, the bar stays in the layout with visibility: hidden, so it can animate (see
  // viewer.css) and is still out of the tab order.
  const setOpen = (value: boolean) => {
    open = value;
    bar.classList.toggle("is-open", open);
    if (open) {
      input.focus();
      input.select();
    } else {
      input.value = "";
      search();
    }
  };

  input.addEventListener("input", search);
  input.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      show(active + (event.shiftKey ? -1 : 1));
    } else if (event.key === "Escape") {
      // Closes the find bar only, not the TOC drawer.
      event.stopPropagation();
      setOpen(false);
    }
  });
  previous.onclick = () => show(active - 1);
  next.onclick = () => show(active + 1);
  close.onclick = () => setOpen(false);

  document.addEventListener("keydown", (event) => {
    // Esc closes the bar wherever the focus is (the input handles it itself).
    if (event.key === "Escape" && open && !bar.inert) {
      setOpen(false);
      return;
    }
    if (
      event.ctrlKey &&
      !event.shiftKey &&
      !event.altKey &&
      !event.metaKey &&
      event.key.toLowerCase() === "f" &&
      !bar.inert
    ) {
      event.preventDefault();
      setOpen(true);
    }
  });

  return {
    element: bar,
    refresh: () => {
      if (open) {
        search();
      }
    },
  };
}
