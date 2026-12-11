/*
 * Author: Jamius Siam
 * Since: 08/12/2026
 */

import { ChevronDown, Heading1, Heading2, PanelLeftClose, PanelLeftOpen, Search } from "lucide";
import { setLocal } from "../platform/ext";
import { element, icon, iconButton, setIcon } from "../ui";
import { addResizer } from "./toc-resize";

export interface TocNode {
  heading: HTMLElement;
  text: string;
  level: number;
  children: TocNode[];
}

// Script marks for the children after the base: x_i, x^2, x_i^2. Accents (\hat x) have none.
const SCRIPT_MARKS: Record<string, string[]> = {
  msub: ["", "_"],
  msup: ["", "^"],
  msubsup: ["", "_", "^"],
  munder: ["", "_"],
  mover: ["", "^"],
  munderover: ["", "_", "^"],
};

// Operator with spaces around it ("t ≤ 24"), except fences, unary signs (first, or right
// after another operator: "= −x") and separators (space after only).
function operatorText(operator: Element): string {
  const text = operator.textContent ?? "";
  const previous = operator.previousElementSibling;
  if (
    operator.getAttribute("stretchy") === "false" ||
    operator.getAttribute("fence") === "true" ||
    !previous ||
    previous.localName === "mo"
  ) {
    return text;
  }
  return operator.getAttribute("separator") === "true" ? `${text} ` : ` ${text} `;
}

// Typeset math as plain text, from KaTeX's MathML (the TeX annotation is skipped):
// "t ≤ 24 h", "10^(−6)", "x_i^2".
function mathText(math: Element): string {
  const walk = (node: Node): string => {
    if (node.nodeType === node.TEXT_NODE) {
      return node.textContent ?? "";
    }
    const element = node as Element;
    if (element.localName === "annotation") {
      return "";
    }
    if (element.localName === "mo") {
      return operatorText(element);
    }
    const marks = element.hasAttribute("accent") || element.hasAttribute("accentunder")
      ? undefined
      : SCRIPT_MARKS[element.localName];
    const text = [...element.childNodes]
      .map((child, index) => {
        const text = walk(child);
        if (!marks || index === 0) {
          return text;
        }
        const script = text.trim();
        return marks[index] + (script.length > 1 ? `(${script})` : script);
      })
      .join("");
    // A space ends the script before a following term: "∑_(k = 1)^n k", not "^nk".
    const next = element.nextElementSibling;
    return marks && next && next.localName !== "mo" ? `${text} ` : text;
  };
  return walk(math).replace(/\s+/g, " ").trim();
}

// Heading text without footnote reference numbers. Image-only headings use the image alt.
// Math reads as its TeX source until KaTeX runs; refresh() relabels the links after that.
export function headingText(heading: HTMLElement): string {
  const copy = heading.cloneNode(true) as HTMLElement;
  for (const ref of copy.querySelectorAll("sup:has([data-footnote-ref]), [data-footnote-ref]")) {
    ref.remove();
  }
  for (const katex of copy.querySelectorAll(".katex")) {
    const math = katex.querySelector(".katex-mathml");
    if (math) {
      katex.replaceWith(mathText(math));
    }
  }
  return (
    copy.textContent?.trim() ||
    copy.querySelector("img[alt]")?.getAttribute("alt")?.trim() ||
    ""
  );
}

// H1-H3 headings as a tree. A heading is the child of the nearest earlier heading with a
// lower level, so skipped levels (h1 then h3) still nest. Footnote headings and headings
// without text are left out.
export function buildToc(root: ParentNode): TocNode[] {
  const tree: TocNode[] = [];
  const stack: TocNode[] = [];

  for (const heading of root.querySelectorAll<HTMLElement>("h1[id], h2[id], h3[id]")) {
    const text = headingText(heading);
    if (!text || heading.closest("section[data-footnotes]")) {
      continue;
    }
    const node: TocNode = { heading, text, level: Number(heading.tagName[1]), children: [] };
    while (stack.length && stack[stack.length - 1].level >= node.level) {
      stack.pop();
    }
    (stack.length ? stack[stack.length - 1].children : tree).push(node);
    stack.push(node);
  }

  return tree;
}

type Entry = [heading: HTMLElement, link: HTMLAnchorElement];

function setFolded(fold: HTMLButtonElement, folded: boolean): void {
  fold.parentElement?.classList.toggle("is-collapsed", folded);
  fold.setAttribute("aria-expanded", String(!folded));
  const label = folded ? "Expand section" : "Collapse section";
  fold.title = label;
  fold.setAttribute("aria-label", label);
}

function renderList(nodes: TocNode[], entries: Entry[]): HTMLUListElement {
  const list = element("ul", "lm-toc-list");
  for (const node of nodes) {
    const item = document.createElement("li");
    const link = document.createElement("a");
    link.href = `#${encodeURIComponent(node.heading.id)}`;
    link.textContent = node.text;
    link.className = `lm-toc-h${node.level}`;
    entries.push([node.heading, link]);
    // H1 and H2 rows start with a collapse button, or an empty space of the same width when
    // they have no sub-headings, so their text lines up.
    if (node.level <= 2) {
      item.classList.add("has-fold");
      if (node.children.length) {
        const fold = element("button", "lm-toc-fold");
        fold.type = "button";
        fold.append(icon(ChevronDown));
        setFolded(fold, false);
        item.append(fold);
      } else {
        item.append(element("span", "lm-toc-fold"));
      }
    }
    item.append(link);
    if (node.children.length) {
      item.append(renderList(node.children, entries));
    }
    list.append(item);
  }
  return list;
}

export interface Toc {
  element: HTMLElement;
  setHidden: (hidden: boolean) => void;
  // Relabels the links and re-checks the highlight after KaTeX and Mermaid ran.
  refresh: () => void;
}

// Left sidebar. Wide windows: docked beside the content, open state stored. Narrow windows, and
// wide ones with drawerOnWide: a drawer over the content, closed on load, not stored. Returns
// undefined without headings.
export function createToc(
  article: HTMLElement,
  wideCollapsed: boolean,
  savedWidth: unknown = 0,
  savedDepth: unknown = 0,
  drawerOnWide = false,
  savedDrawerWidth: unknown = 0,
): Toc | undefined {
  const tree = buildToc(article);
  if (!tree.length) {
    return undefined;
  }

  // Wide enough for the docked sidebar beside the content. With drawerOnWide (a setting),
  // wide windows use the drawer too, so the page keeps its full width.
  const wide = matchMedia("(min-width: 1024px)");
  const docked = () => wide.matches && !drawerOnWide;

  const nav = element("nav", "lm-toc");
  nav.setAttribute("aria-label", "Table of contents");
  // Focusable, so a click on empty drawer space keeps focus inside (see focusout below).
  nav.tabIndex = -1;
  const entries: Entry[] = [];
  const list = renderList(tree, entries);
  list.id = "lm-toc-list";

  const toggle = iconButton(PanelLeftOpen, "");
  toggle.classList.add("lm-toc-toggle");
  toggle.setAttribute("aria-controls", list.id);
  toggle.setAttribute("aria-keyshortcuts", "Alt+Q");
  const title = element("span", "lm-toc-title");
  title.textContent = "Contents";
  // Depth buttons: H1 shows only H1 links, H2 shows H1 and H2 links. At most one is on; with
  // both off, all levels show. Alt+1 and Alt+2 toggle them.
  const depthButtons = [
    iconButton(Heading1, "Show only H1 headings (Alt+1)"),
    iconButton(Heading2, "Show only H1 and H2 headings (Alt+2)"),
  ];
  depthButtons.forEach((button, index) => {
    button.setAttribute("aria-keyshortcuts", `Alt+${index + 1}`);
  });
  const depthGroup = element("div", "lm-toc-depth");
  depthGroup.append(...depthButtons);
  // Search: the input takes the title's place. It filters the links by a case-insensitive
  // regular expression.
  const searchButton = iconButton(Search, "Search headings (Ctrl+Shift+F)");
  searchButton.setAttribute("aria-keyshortcuts", "Control+Shift+F");
  searchButton.classList.add("lm-toc-search-button");
  searchButton.setAttribute("aria-pressed", "false");
  const searchInput = element("input", "lm-toc-search");
  searchInput.type = "search";
  searchInput.placeholder = "Search (regex)";
  searchInput.setAttribute("aria-label", "Search headings, regular expression");
  // The title and the input share one place, so they can cross-fade (see viewer.css).
  const heading = element("div", "lm-toc-heading");
  heading.append(title, searchInput);
  const empty = element("p", "lm-toc-empty");
  empty.textContent = "No matching headings";
  empty.hidden = true;
  const header = element("div", "lm-toc-header");
  header.append(toggle, searchButton, heading, depthGroup);
  // Catches taps outside the open drawer, so they close it without reaching the page.
  const backdrop = element("div", "lm-toc-backdrop");
  nav.append(backdrop, header, list, empty);
  addResizer(nav, savedWidth);
  addResizer(nav, savedDrawerWidth, "drawer");

  let depth = savedDepth === 1 || savedDepth === 2 ? savedDepth : 0;
  let searching = false;
  let narrowOpen = false;
  let hidden = false;
  let pinned: HTMLAnchorElement | undefined;
  let activeLink: HTMLAnchorElement | undefined;
  let pending = false;

  // Highlights the last heading that reached the top of the viewport (the last visible one
  // when the page is scrolled to the end). A clicked link stays active until the user scrolls.
  const update = () => {
    pending = false;
    if (hidden) {
      return;
    }
    const atEnd = innerHeight + scrollY >= document.documentElement.scrollHeight - 2;
    const line = atEnd ? innerHeight : 80;
    // Links hidden by the search, the depth buttons or a collapsed section cannot be active.
    // The search applies the depth itself (see filter) and opens collapsed sections.
    const shown = entries.filter(
      ([heading, link]) =>
        heading.getClientRects().length > 0 &&
        (searching
          ? !link.closest(".is-filtered")
          : (!depth || Number(heading.tagName[1]) <= depth) &&
            !link.parentElement!.parentElement!.closest(".is-collapsed")),
    );
    const passed = shown.filter(([heading]) => heading.getBoundingClientRect().top <= line);
    const next = pinned ?? (passed.pop() ?? shown[0])?.[1];
    if (next === activeLink) {
      return;
    }
    activeLink?.classList.remove("is-active");
    next?.classList.add("is-active");
    activeLink = next;

    // Keep the active link visible in a long list, scrolling only the list itself.
    if (next && nav.classList.contains("is-open")) {
      const top = next.offsetTop;
      if (top < list.scrollTop) {
        list.scrollTop = top;
      } else if (top + next.offsetHeight > list.scrollTop + list.clientHeight) {
        list.scrollTop = top + next.offsetHeight - list.clientHeight;
      }
    }
  };
  const schedule = () => {
    if (!pending) {
      pending = true;
      requestAnimationFrame(update);
    }
  };

  const apply = () => {
    const open = docked() ? !wideCollapsed : narrowOpen;
    if (!open && nav.contains(document.activeElement) && document.activeElement !== toggle) {
      toggle.focus();
    }
    // A closed list and title stay in the layout with visibility: hidden (see viewer.css), so
    // they can animate and are still out of the tab order and the accessibility tree.
    nav.hidden = hidden;
    nav.classList.toggle("is-open", open);
    nav.classList.toggle("is-drawer", !docked());
    document.documentElement.classList.toggle("lm-toc-docked", open && docked() && !hidden);
    toggle.setAttribute("aria-expanded", String(open));
    setIcon(
      toggle,
      open ? PanelLeftClose : PanelLeftOpen,
      open ? "Hide table of contents (Alt+Q)" : "Show table of contents (Alt+Q)",
    );
  };

  // Open and close animate only for a toggle by the user: never on load, on a breakpoint change,
  // on window resize or while the resize handle is dragged (the page margin follows those).
  let animationTimer = 0;
  const animate = () => {
    const root = document.documentElement;
    root.classList.add("lm-toc-animating");
    clearTimeout(animationTimer);
    animationTimer = window.setTimeout(() => root.classList.remove("lm-toc-animating"), 300);
  };

  const setOpen = (open: boolean) => {
    animate();
    if (docked()) {
      wideCollapsed = !open;
      setLocal({ tocCollapsed: wideCollapsed });
    } else {
      narrowOpen = open;
    }
    apply();
  };
  const closeDrawer = () => {
    if (narrowOpen && !docked()) {
      setOpen(false);
    }
  };

  const applyDepth = () => {
    nav.dataset.depth = String(depth);
    depthButtons.forEach((button, index) => {
      button.setAttribute("aria-pressed", String(depth === index + 1));
    });
  };
  const toggleDepth = (level: number) => {
    depth = depth === level ? 0 : level;
    setLocal({ tocDepth: depth });
    applyDepth();
    if (searching) {
      filter();
    }
    schedule();
  };
  depthButtons.forEach((button, index) => {
    button.onclick = () => toggleDepth(index + 1);
  });

  // Shows the matching links and the links above them. Only links the depth buttons show can
  // match. An invalid pattern filters nothing.
  const filter = () => {
    let pattern: RegExp | undefined;
    let invalid = false;
    try {
      pattern = searchInput.value ? new RegExp(searchInput.value, "i") : undefined;
    } catch {
      invalid = true;
    }
    searchInput.setAttribute("aria-invalid", String(invalid));
    const matches = new Set(
      entries
        .filter(([heading]) => !depth || Number(heading.tagName[1]) <= depth)
        .map(([, link]) => link)
        .filter((link) => !pattern || pattern.test(link.textContent ?? "")),
    );
    for (const item of list.querySelectorAll("li")) {
      const listed = [...item.querySelectorAll("a")].some((link) => matches.has(link));
      item.classList.toggle("is-filtered", !listed);
    }
    empty.hidden = matches.size > 0;
    schedule();
  };
  // The swap animates only while this class is set, not when the sidebar opens or closes.
  let searchTimer = 0;
  const setSearching = (on: boolean) => {
    searching = on;
    nav.classList.add("is-search-animating");
    clearTimeout(searchTimer);
    searchTimer = window.setTimeout(() => nav.classList.remove("is-search-animating"), 200);
    nav.classList.toggle("is-searching", on);
    searchButton.setAttribute("aria-pressed", String(on));
    if (on) {
      searchInput.focus();
    } else {
      if (document.activeElement === searchInput) {
        searchButton.focus();
      }
      searchInput.value = "";
      filter();
    }
  };
  searchButton.onclick = () => setSearching(!searching);
  searchInput.addEventListener("input", filter);
  searchInput.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      // Closes the search only, not the narrow drawer.
      event.stopPropagation();
      setSearching(false);
    }
  });

  toggle.onclick = () => setOpen(!nav.classList.contains("is-open"));
  backdrop.onclick = (event) => {
    // The backdrop also lies under the drawer's own empty space; only taps beside it close.
    if (event.clientX > nav.getBoundingClientRect().right) {
      closeDrawer();
    }
  };
  list.addEventListener("click", (event) => {
    const fold = (event.target as Element).closest<HTMLButtonElement>("button.lm-toc-fold");
    if (fold) {
      setFolded(fold, fold.getAttribute("aria-expanded") === "true");
      schedule();
      return;
    }
    const link = (event.target as Element).closest("a");
    if (!link) {
      return;
    }
    pinned = link;
    schedule();
    if (narrowOpen && !docked()) {
      setOpen(false);
      // The link is gone; move focus to its heading so keyboard users keep their place.
      const heading = entries.find(([, entry]) => entry === link)![0];
      heading.tabIndex = -1;
      heading.focus({ preventScroll: true });
    }
  });
  nav.addEventListener("focusout", (event) => {
    if (!nav.contains(event.relatedTarget as Node | null)) {
      closeDrawer();
    }
  });
  document.addEventListener("keydown", (event) => {
    // Esc closes an open search first (the input handles it itself when it has focus), then
    // the narrow drawer.
    if (event.key === "Escape" && !nav.inert && searching) {
      setSearching(false);
      return;
    }
    if (event.key === "Escape" && !nav.inert && narrowOpen && !docked()) {
      setOpen(false);
      toggle.focus();
    }
    // Alt+Q shows or hides the sidebar. Alt+1 and Alt+2 toggle the H1 and H2 depth buttons.
    // event.code, so the keys work on any keyboard layout.
    if (
      event.altKey &&
      !event.ctrlKey &&
      !event.shiftKey &&
      !event.metaKey &&
      !hidden &&
      !nav.inert
    ) {
      const level = ({ Digit1: 1, Digit2: 2 } as Record<string, number>)[event.code];
      if (level) {
        event.preventDefault();
        toggleDepth(level);
        return;
      }
      if (event.code === "KeyQ") {
        event.preventDefault();
        setOpen(!nav.classList.contains("is-open"));
        return;
      }
    }
    // Ctrl+Shift+F opens the sidebar if needed and focuses the search.
    if (
      event.ctrlKey &&
      event.shiftKey &&
      !event.altKey &&
      !event.metaKey &&
      event.key.toLowerCase() === "f" &&
      !hidden &&
      !nav.inert
    ) {
      event.preventDefault();
      if (!nav.classList.contains("is-open")) {
        setOpen(true);
      }
      if (searching) {
        searchInput.focus();
        searchInput.select();
      } else {
        setSearching(true);
      }
    }
  });
  wide.addEventListener("change", () => {
    narrowOpen = false;
    apply();
    schedule();
  });

  addEventListener("scroll", schedule, { passive: true });
  addEventListener("resize", schedule, { passive: true });
  for (const type of ["wheel", "touchmove", "keydown"]) {
    addEventListener(type, () => (pinned = undefined), { passive: true });
  }

  applyDepth();
  apply();
  schedule();

  return {
    element: nav,
    setHidden: (value) => {
      hidden = value;
      narrowOpen = false;
      apply();
      schedule();
    },
    refresh: () => {
      for (const [heading, link] of entries) {
        link.textContent = headingText(heading);
      }
      schedule();
    },
  };
}
