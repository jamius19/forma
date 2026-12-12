/*
 * Author: Jamius Siam
 * Since: 10/12/2026
 */

import type MiniSearch from "minisearch";
import { Hash, Pilcrow, Search, Sparkles } from "lucide";
import { getLocal, sendMessage } from "../platform/ext";
import { element, icon } from "../ui";
import { SKIP } from "./find";
import { headingText } from "./toc";

export interface SearchItem {
  id: number;
  kind: "heading" | "text";
  // Heading text; empty for a text block.
  title: string;
  // Block text; empty for a heading.
  text: string;
  // Headings above the item, outermost first.
  path: string[];
  target: HTMLElement;
}

export interface SearchResult {
  item: SearchItem;
  // Words of the item that matched (lower case), for the highlight.
  terms: string[];
  // Found by meaning only (semantic search), not by its words.
  meaning?: boolean;
}

// Text the semantic model reads for an item: its headings, then its own text.
export function itemText(item: SearchItem): string {
  const heading = [...item.path, item.title].filter(Boolean).join(" › ");
  return (item.text ? `${heading}: ${item.text}` : heading).slice(0, 1000);
}

// Merges word results with meaning results by reciprocal rank fusion: each list gives an item
// 1 / (60 + rank), and the sums decide the order. Meaning results count only above a cosine
// similarity of `threshold`, so unrelated text does not show up.
export function mergeResults(
  words: SearchResult[],
  items: SearchItem[],
  similarity: number[],
  limit = 20,
  threshold = 0.3,
): SearchResult[] {
  const scores = new Map<SearchItem, SearchResult & { score: number }>();
  words.forEach((result, rank) => scores.set(result.item, { ...result, score: 1 / (61 + rank) }));
  items
    .map((item, index) => ({ item, value: similarity[index] }))
    .filter(({ value }) => value >= threshold)
    .sort((a, b) => b.value - a.value)
    .slice(0, limit)
    .forEach(({ item }, rank) => {
      const entry = scores.get(item);
      if (entry) {
        entry.score += 1 / (61 + rank);
      } else {
        scores.set(item, { item, terms: [], meaning: true, score: 1 / (61 + rank) });
      }
    });
  return [...scores.values()]
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map(({ score: _score, ...result }) => result);
}

// Vectors from the semantic model (the offscreen document, through the service worker).
async function embed(texts: string[]): Promise<number[][]> {
  const reply = await sendMessage<{ value?: number[][]; error?: string }>({ type: "embed", texts });
  if (!reply?.value) {
    throw new Error(reply?.error ?? "No reply from the semantic search model");
  }
  return reply.value;
}

const dot = (a: number[], b: number[]) =>
  a.reduce((sum, value, index) => sum + value * b[index], 0);

// Shown text of an element, without KaTeX's MathML copy, Mermaid's SVG and buttons.
function visibleText(root: Element): string {
  let text = "";
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (!node.parentElement!.closest(SKIP)) {
      text += node.textContent;
    }
  }
  return text.replace(/\s+/g, " ").trim();
}

// The article's headings and text blocks, in order. A list gives one block per top-level
// item, and so do the footnotes.
export function collectItems(article: HTMLElement): SearchItem[] {
  const items: SearchItem[] = [];
  const stack: { level: number; title: string }[] = [];
  const path = () => stack.map((heading) => heading.title);

  for (const child of article.children as HTMLCollectionOf<HTMLElement>) {
    if (/^H[1-6]$/.test(child.tagName)) {
      const level = Number(child.tagName[1]);
      while (stack.length && stack[stack.length - 1].level >= level) {
        stack.pop();
      }
      const title = headingText(child);
      if (title) {
        const id = items.length;
        items.push({ id, kind: "heading", title, text: "", path: path(), target: child });
        stack.push({ level, title });
      }
      continue;
    }
    const blocks = child.matches("ul, ol")
      ? [...child.children]
      : child.matches("section[data-footnotes]")
        ? [...child.querySelectorAll(":scope > ol > li")]
        : [child];
    for (const block of blocks as HTMLElement[]) {
      const text = visibleText(block);
      if (text) {
        const id = items.length;
        items.push({ id, kind: "text", title: "", text, path: path(), target: block });
      }
    }
  }
  return items;
}

// Ranked search over the items: typos allowed (fuzzy), word starts match (prefix) for words of
// 3 letters or more (so "in" does not match "invoices"), headings count three times as much as
// text. All words must match; if nothing does, any word may.
export function createIndex(
  MiniSearchClass: typeof MiniSearch,
  items: SearchItem[],
): (query: string) => SearchResult[] {
  const index = new MiniSearchClass({ fields: ["title", "text"] });
  index.addAll(items.map(({ id, title, text }) => ({ id, title, text })));
  const options = {
    boost: { title: 3 },
    prefix: (term: string) => term.length >= 3,
    fuzzy: 0.2,
  };
  return (query) => {
    let results = index.search(query, { ...options, combineWith: "AND" });
    if (!results.length) {
      results = index.search(query, options);
    }
    return results.slice(0, 20).map((result) => ({ item: items[result.id], terms: result.terms }));
  };
}

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// Up to `length` characters of text around the first matched term, with the terms in <mark>.
export function highlight(text: string, terms: string[], length = 160): DocumentFragment {
  const fragment = document.createDocumentFragment();
  const pattern = terms.length
    ? new RegExp(`(${terms.map(escape).sort((a, b) => b.length - a.length).join("|")})`, "gi")
    : undefined;
  let start = 0;
  if (text.length > length) {
    const first = pattern ? text.search(pattern) : -1;
    start = Math.max(0, Math.min(first - 40, text.length - length));
    // Start at a word.
    if (start > 0) {
      const space = text.indexOf(" ", start);
      start = space >= 0 && space < start + 20 ? space + 1 : start;
    }
  }
  const end = Math.min(text.length, start + length);
  const part = text.slice(start, end);
  if (start > 0) {
    fragment.append("…");
  }
  for (const [index, piece] of (pattern ? part.split(pattern) : [part]).entries()) {
    // split() with a capture group puts the matches at odd indexes.
    if (index % 2) {
      const mark = document.createElement("mark");
      mark.textContent = piece;
      fragment.append(mark);
    } else if (piece) {
      fragment.append(piece);
    }
  }
  if (end < text.length) {
    fragment.append("…");
  }
  return fragment;
}

// Search dialog opened with Ctrl+K: a glass search box near the top of the window over a
// blurred page; the results open below it once there is a query.
// It searches the rendered document's headings and text (not the raw view). Arrow keys pick
// a result, Enter jumps to it and flashes it, Esc or a click outside closes. MiniSearch and
// the index load on the first open. With semantic search on (settings page), results also
// come by meaning: they arrive a moment after the word results and merge into them.
export function createQuickSearch(article: HTMLElement): HTMLDialogElement {
  const dialog = element("dialog", "lm-quick");
  dialog.setAttribute("aria-label", "Search the document");
  const field = element("div", "lm-quick-field");
  const input = element("input", "lm-quick-input");
  input.type = "text";
  input.placeholder = "Search headings and text";
  input.setAttribute("role", "combobox");
  input.setAttribute("aria-expanded", "true");
  input.setAttribute("aria-autocomplete", "list");
  input.setAttribute("aria-controls", "lm-quick-results");
  const kbd = element("kbd", "lm-quick-kbd");
  kbd.textContent = "Esc";
  // Shown while semantic search is on; it pulses while the document is being read.
  const meaningBadge = element("span", "lm-quick-meaning");
  meaningBadge.append(icon(Sparkles));
  meaningBadge.hidden = true;
  field.append(icon(Search), input, meaningBadge, kbd);
  const list = element("div", "lm-quick-results");
  list.id = "lm-quick-results";
  list.setAttribute("role", "listbox");
  list.hidden = true;
  dialog.append(field, list);

  let search: ((query: string) => SearchResult[]) | undefined;
  let items: SearchItem[] = [];
  let results: SearchResult[] = [];
  // Semantic search: the items' vectors (made on the first open with it on), and a counter
  // that drops replies for an older query.
  let vectors: Promise<number[][]> | undefined;
  let semanticTimer = 0;
  let semanticRun = 0;
  let active = 0;
  let closing = false;

  const setActive = (index: number) => {
    active = results.length ? (index + results.length) % results.length : 0;
    for (const [i, option] of [...list.children].entries()) {
      option.setAttribute("aria-selected", String(i === active));
    }
    const option = list.children[active];
    if (option?.id) {
      input.setAttribute("aria-activedescendant", option.id);
      option.scrollIntoView({ block: "nearest" });
    } else {
      input.removeAttribute("aria-activedescendant");
    }
  };

  const optionFor = ({ item, terms, meaning }: SearchResult, index: number) => {
    const option = element("div", "lm-quick-item");
    option.id = `lm-quick-${index}`;
    option.setAttribute("role", "option");
    const body = element("div", "lm-quick-body");
    if (item.path.length) {
      const path = element("span", "lm-quick-path");
      path.textContent = item.path.join(" › ");
      body.append(path);
    }
    const main = element("span", item.kind === "heading" ? "lm-quick-title" : "lm-quick-snippet");
    main.append(highlight(item.kind === "heading" ? item.title : item.text, terms));
    body.append(main);
    option.append(icon(meaning ? Sparkles : item.kind === "heading" ? Hash : Pilcrow), body);
    if (meaning) {
      option.title = "Found by meaning";
    }
    option.addEventListener("pointermove", () => active !== index && setActive(index));
    option.addEventListener("click", () => go(index));
    return option;
  };

  const status = (text: string) => {
    const p = element("p", "lm-quick-status");
    p.textContent = text;
    return p;
  };

  const show = (next: SearchResult[], keepActive = false) => {
    const current = results[active]?.item;
    results = next;
    list.replaceChildren(...(results.length ? results.map(optionFor) : [status("No results")]));
    const kept = keepActive ? results.findIndex((result) => result.item === current) : -1;
    setActive(Math.max(0, kept));
  };

  const disableMeaning = (error: unknown) => {
    console.error("Forma: semantic search failed", error);
    meaningBadge.hidden = true;
    vectors = undefined;
  };

  // Meaning results for the query, 250ms after the last key, merged into the word results.
  const searchMeaning = (query: string, words: SearchResult[]) => {
    clearTimeout(semanticTimer);
    const run = ++semanticRun;
    if (!vectors || query.length < 3) {
      return;
    }
    semanticTimer = window.setTimeout(async () => {
      try {
        const [[queryVector], itemVectors] = await Promise.all([embed([query]), vectors!]);
        if (run === semanticRun) {
          const similarity = itemVectors.map((vector) => dot(vector, queryVector));
          show(mergeResults(words, items, similarity), true);
        }
      } catch (error) {
        disableMeaning(error);
      }
    }, 250);
  };

  const render = async () => {
    if (!search) {
      const { default: MiniSearchClass } = await import("minisearch");
      if (!search) {
        items = collectItems(article);
        search = createIndex(MiniSearchClass, items);
      }
    }
    const query = input.value.trim();
    // Only the search box shows until there is a query.
    list.hidden = !query;
    const words = query ? search(query) : [];
    show(words);
    searchMeaning(query, words);
  };

  // Semantic search is read on every open, so a change on the settings page applies without a
  // reload. The document is read once (a few seconds for a long one).
  const startMeaning = async () => {
    const { semanticSearch, semanticModelReady } = await getLocal({
      semanticSearch: false,
      semanticModelReady: false,
    });
    const on = semanticSearch && semanticModelReady;
    meaningBadge.hidden = !on;
    meaningBadge.title = "Search by meaning is on";
    if (!on) {
      vectors = undefined;
      return;
    }
    if (!vectors) {
      await render();
      meaningBadge.classList.add("is-loading");
      meaningBadge.title = "Reading the document for search by meaning…";
      vectors = embed(items.map(itemText));
      vectors
        .then(() => {
          meaningBadge.classList.remove("is-loading");
          meaningBadge.title = "Search by meaning is on";
          void render();
        })
        .catch(disableMeaning);
    }
  };

  const open = () => {
    closing = false;
    dialog.classList.remove("is-closing");
    dialog.showModal();
    input.select();
    void render();
    void startMeaning();
  };

  // Fades out (150ms, see viewer.css), then closes; then runs `after`, so the page focus the
  // dialog restores does not undo a jump.
  const close = (after?: () => void) => {
    if (!dialog.open || closing) {
      return;
    }
    closing = true;
    dialog.classList.add("is-closing");
    setTimeout(() => {
      dialog.close();
      after?.();
    }, 150);
  };

  const go = (index: number) => {
    const target = results[index]?.item.target;
    if (!target) {
      return;
    }
    const flash = () => {
      target.classList.remove("lm-quick-flash");
      void target.offsetWidth;
      target.classList.add("lm-quick-flash");
      target.addEventListener("animationend", () => target.classList.remove("lm-quick-flash"), {
        once: true,
      });
    };
    close(() => {
      // The flash starts when the scroll stops. A target already in place does not scroll,
      // so there is no scrollend: it flashes at once. The page scrolls to center the target,
      // within the scroll range.
      const { top, height } = target.getBoundingClientRect();
      const max = document.documentElement.scrollHeight - innerHeight;
      const to = Math.min(max, Math.max(0, scrollY + top + height / 2 - innerHeight / 2));
      if (Math.abs(to - scrollY) < 1) {
        flash();
        return;
      }
      document.addEventListener("scrollend", flash, { once: true });
      const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
      target.scrollIntoView({ block: "center", behavior: reduce ? "auto" : "smooth" });
    });
  };

  input.addEventListener("input", () => void render());
  input.addEventListener("keydown", (event) => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      setActive(active + (event.key === "ArrowDown" ? 1 : -1));
    } else if (event.key === "Enter") {
      event.preventDefault();
      go(active);
    }
  });
  dialog.addEventListener("keydown", (event) => {
    // Esc closes the dialog only, not a search or the TOC drawer behind it.
    if (event.key === "Escape") {
      event.stopPropagation();
    }
  });
  // Esc: animate the close instead of the browser's instant one.
  dialog.addEventListener("cancel", (event) => {
    event.preventDefault();
    close();
  });
  // A click on the blurred page around the box.
  dialog.addEventListener("click", (event) => {
    const rect = dialog.getBoundingClientRect();
    const inside =
      event.clientX >= rect.left &&
      event.clientX <= rect.right &&
      event.clientY >= rect.top &&
      event.clientY <= rect.bottom;
    if (event.target === dialog && !inside) {
      close();
    }
  });
  dialog.addEventListener("close", () => {
    closing = false;
    dialog.classList.remove("is-closing");
  });

  document.addEventListener("keydown", (event) => {
    if (
      event.ctrlKey &&
      !event.shiftKey &&
      !event.altKey &&
      !event.metaKey &&
      event.key.toLowerCase() === "k" &&
      !dialog.inert
    ) {
      event.preventDefault();
      if (dialog.open) {
        close();
      } else if (!article.hidden) {
        open();
      }
    }
  });

  return dialog;
}
