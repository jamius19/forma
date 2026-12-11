/*
 * Author: Jamius Siam
 * Since: 08/12/2026
 */

import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderMarkdown } from "../src/viewer/render";
import { buildToc, createToc } from "../src/viewer/toc";

// Stub of the extension storage API, set before ext.ts loads.
const storageCalls = vi.hoisted(() => {
  const calls: object[] = [];
  (globalThis as { chrome?: unknown }).chrome = {
    storage: { local: { set: async (values: object) => void calls.push(values) } },
  };
  return calls;
});

// jsdom has no matchMedia. This stub lets a test flip the 1024px breakpoint.
const media = {
  matches: true,
  listeners: [] as (() => void)[],
  addEventListener(_type: string, listener: () => void) {
    this.listeners.push(listener);
  },
};
window.matchMedia = (() => media) as unknown as typeof window.matchMedia;

function setWide(wide: boolean): void {
  media.matches = wide;
  media.listeners.forEach((listener) => listener());
}

function article(source: string): HTMLElement {
  const root = document.createElement("article");
  renderMarkdown(source, root);
  document.body.replaceChildren(root);
  return root;
}

describe("createToc", () => {
  beforeEach(() => setWide(true));

  it("returns nothing for a document without H1-H3", () => {
    expect(createToc(article("Text only.\n\n#### Small"), false)).toBeUndefined();
  });

  it("hides the sidebar and undocks the page in raw view", () => {
    const toc = createToc(article("# One\n\n## Two"), false)!;
    document.body.append(toc.element);
    expect(document.documentElement.classList.contains("lm-toc-docked")).toBe(true);
    toc.setHidden(true);
    expect(toc.element.hidden).toBe(true);
    expect(document.documentElement.classList.contains("lm-toc-docked")).toBe(false);
    toc.setHidden(false);
  });

  it("closes the narrow drawer when the breakpoint changes", () => {
    const toc = createToc(article("# One"), false)!;
    document.body.append(toc.element);
    setWide(false);
    const toggle = toc.element.querySelector("button")!;
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    expect(toc.element.classList.contains("is-drawer")).toBe(true);
    toggle.click();
    expect(toc.element.classList.contains("is-open")).toBe(true);
    setWide(true);
    setWide(false);
    expect(toc.element.classList.contains("is-open")).toBe(false);
  });

  it("shows and hides the sidebar with Alt+Q", () => {
    setWide(false);
    const toc = createToc(article("# One"), false)!;
    document.body.append(toc.element);
    const press = () =>
      document.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyQ", altKey: true }));
    press();
    expect(toc.element.classList.contains("is-open")).toBe(true);
    press();
    expect(toc.element.classList.contains("is-open")).toBe(false);
    setWide(true);
  });

  it("uses the drawer on wide windows when asked", () => {
    setWide(true);
    const toc = createToc(article("# One"), false, 0, 0, true)!;
    expect(toc.element.classList.contains("is-drawer")).toBe(true);
    expect(toc.element.classList.contains("is-open")).toBe(false);
    expect(document.documentElement.classList.contains("lm-toc-docked")).toBe(false);
  });

  it("resizes the drawer and saves its own width", () => {
    const toc = createToc(article("# One"), false, 0, 0, true, 30)!;
    const width = () => document.documentElement.style.getPropertyValue("--toc-drawer-width");
    expect(width()).toBe("30rem");
    const handle = toc.element.querySelector<HTMLElement>('.lm-toc-resize[data-mode="drawer"]')!;
    handle.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight" }));
    expect(width()).toBe("31rem");
    expect(storageCalls.at(-1)).toEqual({ tocDrawerWidth: 31 });
  });

  it("animates only a toggle by the user", () => {
    vi.useFakeTimers();
    const root = document.documentElement;
    // An earlier test's toggle may still have its (real) timer running.
    root.classList.remove("lm-toc-animating");
    const toc = createToc(article("# One"), false)!;
    document.body.append(toc.element);
    expect(root.classList.contains("lm-toc-animating")).toBe(false);
    toc.element.querySelector("button")!.click();
    expect(root.classList.contains("lm-toc-animating")).toBe(true);
    vi.advanceTimersByTime(300);
    expect(root.classList.contains("lm-toc-animating")).toBe(false);
    setWide(false);
    expect(root.classList.contains("lm-toc-animating")).toBe(false);
    vi.useRealTimers();
  });

  it("links each heading, even with duplicate raw HTML ids", () => {
    const root = article('<h2 id="same">First</h2>\n\n<h2 id="same">Second</h2>');
    expect(buildToc(root).map((node) => node.heading.textContent)).toEqual(["First", "Second"]);
    const toc = createToc(root, false)!;
    expect([...toc.element.querySelectorAll("a")].map((link) => link.textContent)).toEqual([
      "First",
      "Second",
    ]);
  });

  it("drops footnote numbers and falls back to image alt text", () => {
    const root = article("## Intro[^1]\n\n## ![Logo](x.png)\n\n## ![](y.png)\n\n[^1]: Note.");
    expect(buildToc(root).map((node) => node.text)).toEqual(["Intro", "Logo"]);
  });

  it("toggles the H1 and H2 depth buttons, one at a time, and saves the depth", () => {
    const toc = createToc(article("# One\n\n## Two\n\n### Three"), false, 0, 2)!;
    const [h1, h2] = toc.element.querySelectorAll<HTMLButtonElement>(".lm-toc-depth button");
    const state = () => [
      toc.element.dataset.depth,
      h1.getAttribute("aria-pressed"),
      h2.getAttribute("aria-pressed"),
    ];
    expect(state()).toEqual(["2", "false", "true"]);
    h1.click();
    expect(state()).toEqual(["1", "true", "false"]);
    expect(storageCalls.at(-1)).toEqual({ tocDepth: 1 });
    h1.click();
    expect(state()).toEqual(["0", "false", "false"]);
    expect(storageCalls.at(-1)).toEqual({ tocDepth: 0 });
    // Alt+1 and Alt+2 toggle the buttons too.
    const press = (code: string) =>
      document.dispatchEvent(new KeyboardEvent("keydown", { code, altKey: true }));
    press("Digit2");
    expect(state()).toEqual(["2", "false", "true"]);
    press("Digit1");
    expect(state()).toEqual(["1", "true", "false"]);
    press("Digit1");
    expect(state()).toEqual(["0", "false", "false"]);
    expect(createToc(article("# One"), false, 0, "junk")!.element.dataset.depth).toBe("0");
  });

  it("collapses and expands H1 and H2 sections", () => {
    const toc = createToc(article("# One\n\n## Two\n\n### Three\n\n# Four"), false)!;
    const folds = toc.element.querySelectorAll<HTMLElement>(".lm-toc-fold");
    // One, Two: buttons. Four: no sub-headings, so an empty space.
    expect([...folds].map((fold) => fold.localName)).toEqual(["button", "button", "span"]);
    const [one] = folds;
    one.click();
    expect(one.getAttribute("aria-expanded")).toBe("false");
    expect(one.parentElement!.classList.contains("is-collapsed")).toBe(true);
    one.click();
    expect(one.getAttribute("aria-expanded")).toBe("true");
    expect(one.parentElement!.classList.contains("is-collapsed")).toBe(false);
  });

  it("filters the links by a regular expression and keeps their parents", () => {
    const toc = createToc(article("# Setup\n\n## Install\n\n## Config\n\n# Usage"), false)!;
    // Attached, so the search input can take focus.
    document.body.append(toc.element);
    const button = toc.element.querySelector<HTMLButtonElement>(".lm-toc-search-button")!;
    const input = toc.element.querySelector<HTMLInputElement>(".lm-toc-search")!;
    const listed = () =>
      [...toc.element.querySelectorAll("li:not(.is-filtered) > a")].map((link) => link.textContent);
    const search = (value: string) => {
      input.value = value;
      input.dispatchEvent(new Event("input"));
    };

    button.click();
    expect(toc.element.classList.contains("is-searching")).toBe(true);
    search("^conf|usage");
    expect(listed()).toEqual(["Setup", "Config", "Usage"]);
    search("(");
    expect(input.getAttribute("aria-invalid")).toBe("true");
    expect(listed()).toEqual(["Setup", "Install", "Config", "Usage"]);
    search("nothing");
    expect(toc.element.querySelector<HTMLElement>(".lm-toc-empty")!.hidden).toBe(false);
    input.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    expect(toc.element.classList.contains("is-searching")).toBe(false);
    document.dispatchEvent(
      new KeyboardEvent("keydown", { key: "F", ctrlKey: true, shiftKey: true }),
    );
    expect(toc.element.classList.contains("is-searching")).toBe(true);
    expect(document.activeElement).toBe(input);
    input.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    expect(toc.element.classList.contains("is-searching")).toBe(false);
    expect(input.value).toBe("");
    // Esc also closes the search when the focus is elsewhere.
    button.click();
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    expect(toc.element.classList.contains("is-searching")).toBe(false);
    expect(listed()).toEqual(["Setup", "Install", "Config", "Usage"]);
  });

  it("searches only the links the depth buttons show", () => {
    const toc = createToc(
      article("# Setup\n\n## Install\n\n### Install notes\n\n# Usage install"),
      false,
    )!;
    document.body.append(toc.element);
    const [h1, h2] = toc.element.querySelectorAll<HTMLButtonElement>(".lm-toc-depth button");
    const input = toc.element.querySelector<HTMLInputElement>(".lm-toc-search")!;
    const listed = () =>
      [...toc.element.querySelectorAll("li:not(.is-filtered) > a")].map((link) => link.textContent);

    toc.element.querySelector<HTMLButtonElement>(".lm-toc-search-button")!.click();
    input.value = "install";
    input.dispatchEvent(new Event("input"));
    expect(listed()).toEqual(["Setup", "Install", "Install notes", "Usage install"]);
    // The search runs again when the depth changes.
    h2.click();
    expect(listed()).toEqual(["Setup", "Install", "Usage install"]);
    h1.click();
    expect(listed()).toEqual(["Usage install"]);
    h1.click();
    expect(listed()).toEqual(["Setup", "Install", "Install notes", "Usage install"]);
  });

  describe("resize handle", () => {
    // jsdom: 1024px window and 16px rem, so the max is min(36, 64 - 27) = 36rem.
    const width = () => document.documentElement.style.getPropertyValue("--toc-width");
    const handleOf = (saved: unknown) => {
      const toc = createToc(article("# One"), false, saved)!;
      const handle = toc.element.querySelector<HTMLElement>(".lm-toc-resize")!;
      handle.setPointerCapture = () => {};
      handle.releasePointerCapture = () => handle.dispatchEvent(new Event("lostpointercapture"));
      return handle;
    };
    const pointer = (type: string, clientX: number) =>
      Object.assign(new MouseEvent(type, { button: 0, clientX }), { pointerId: 1 });
    const end = (handle: HTMLElement) => {
      handle.dispatchEvent(pointer("pointerup", 0));
      handle.dispatchEvent(new Event("lostpointercapture"));
    };

    it("clamps stored values and ignores invalid ones", () => {
      handleOf(30);
      expect(width()).toBe("30rem");
      handleOf(10);
      expect(width()).toBe("14rem");
      for (const junk of ["abc", { a: 1 }, Number.NaN, 450]) {
        handleOf(junk);
        expect(width()).toBe("20rem");
      }
      const narrowWindow = window.innerWidth;
      window.innerWidth = 800;
      handleOf(30);
      expect(width()).toBe("23rem");
      window.innerWidth = narrowWindow;
    });

    it("saves keyboard changes and resets on double-click", () => {
      const handle = handleOf(0);
      handle.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight" }));
      expect(width()).toBe("21rem");
      expect(storageCalls.at(-1)).toEqual({ tocWidth: 21 });
      handle.dispatchEvent(new MouseEvent("dblclick"));
      expect(width()).toBe("20rem");
      expect(storageCalls.at(-1)).toEqual({ tocWidth: 0 });
    });

    it("saves once after a drag, nothing after a click, and ignores stray pointerups", () => {
      const handle = handleOf(0);
      const calls = storageCalls.length;

      handle.dispatchEvent(pointer("pointerdown", 100));
      handle.dispatchEvent(pointer("pointermove", 132));
      handle.dispatchEvent(pointer("pointermove", 164));
      end(handle);
      expect(width()).toBe("24rem");
      expect(storageCalls.slice(calls)).toEqual([{ tocWidth: 24 }]);

      handle.dispatchEvent(pointer("pointerdown", 100));
      end(handle);
      expect(storageCalls.length).toBe(calls + 1);

      handle.dispatchEvent(new MouseEvent("dblclick"));
      handle.dispatchEvent(pointer("pointerup", 500));
      handle.dispatchEvent(new Event("lostpointercapture"));
      expect(width()).toBe("20rem");
      expect(storageCalls.at(-1)).toEqual({ tocWidth: 0 });
    });

    it("cancels a drag with Escape", () => {
      const handle = handleOf(0);
      const calls = storageCalls.length;
      handle.dispatchEvent(pointer("pointerdown", 100));
      handle.dispatchEvent(pointer("pointermove", 260));
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
      expect(width()).toBe("20rem");
      expect(storageCalls.length).toBe(calls);
    });
  });
});
