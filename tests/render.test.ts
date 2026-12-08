/*
 * Author: Jamius Siam
 * Since: 08/12/2026
 */

import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { renderMarkdown } from "../src/viewer/render";
import { addTableControls } from "../src/viewer/tables";
import { typesetMath } from "../src/viewer/math";
import { buildToc, type TocNode } from "../src/viewer/toc";

const demo = readFileSync("samples/demo.md", "utf8");

function render(source: string): HTMLElement {
  const root = document.createElement("article");
  renderMarkdown(source, root);
  return root;
}

describe("renderMarkdown on samples/demo.md", () => {
  const root = render(demo);

  it("renders headings with ids", () => {
    expect(root.querySelector("h1")?.textContent).toBe("Forma demo");
    expect(root.querySelector("h1")?.id).toBe("forma-demo");
    expect(root.querySelector("#links-and-images")).not.toBeNull();
    expect(root.querySelectorAll("h6")).toHaveLength(1);
  });

  it("renders GFM tables, task lists, strikethrough and autolinks", () => {
    expect(root.querySelector(".table-scroll > table")).not.toBeNull();
    expect(root.querySelectorAll('input[type="checkbox"]')).toHaveLength(3);
    expect(root.querySelector("del")?.textContent).toBe("struck through");
    expect(root.querySelector('a[href="https://example.com"]')).not.toBeNull();
  });

  it("highlights code blocks", () => {
    const blocks = root.querySelectorAll("pre > code.hljs");
    expect(blocks.length).toBeGreaterThanOrEqual(6);
    expect(root.querySelector(".hljs-keyword")).not.toBeNull();
    expect(root.querySelector(".hljs-string")).not.toBeNull();
  });

  it("emits math and mermaid placeholders", () => {
    expect(root.querySelectorAll("span.math")).toHaveLength(2);
    expect(root.querySelectorAll('div.math[data-display="block"]')).toHaveLength(1);
    expect(root.textContent).toContain("Prices like $5 and $6 stay text.");
    expect(root.querySelectorAll("div.mermaid")).toHaveLength(3);
    expect(root.querySelector("div.mermaid")?.textContent).toContain("A[Open .md file] --> B{Plain text?}");
  });

  it("keeps relative links and images as written", () => {
    expect(root.querySelector('a[href="./notes.md"]')).not.toBeNull();
    expect(root.querySelector('img[src="./images/leaf.svg"]')).not.toBeNull();
  });

  it("removes scripts, event handlers and javascript: URLs", () => {
    expect(root.querySelector("script")).toBeNull();
    expect(root.querySelector("[onerror]")).toBeNull();
    expect(root.innerHTML).not.toContain("javascript:");
  });

  it("removes <style>, forms and non-checkbox inputs", () => {
    expect(root.querySelector("style, form, button, textarea, select")).toBeNull();
    expect(root.querySelector('input:not([type="checkbox"])')).toBeNull();
    expect(root.querySelectorAll('input[type="checkbox"]')).toHaveLength(3);
  });

  it("renders footnotes with links both ways", () => {
    const ref = root.querySelector<HTMLAnchorElement>("a[data-footnote-ref]")!;
    const note = root.querySelector(ref.getAttribute("href")!)!;
    expect(note.closest("section[data-footnotes]")).not.toBeNull();
    const back = note.querySelector("a[data-footnote-backref]")!;
    expect(root.querySelector(back.getAttribute("href")!)).not.toBeNull();
  });

  it("drops the text of removed form controls, but keeps other removed tags' text", () => {
    const html = render(
      [
        '<form action="/x"><input name="p"><button>Send</button></form>',
        "<textarea>secret</textarea><select><option>opt</option></select>",
        "<p><font>kept</font></p>",
      ].join("\n\n"),
    );
    expect(html.textContent).not.toMatch(/Send|secret|opt/);
    expect(html.textContent).toContain("kept");
  });

  it("strips inline styles from markdown HTML", () => {
    const styled = render('<div style="position:fixed;inset:0">x</div>');
    expect(styled.querySelector("[style]")).toBeNull();
  });

  it("typesets math with KaTeX after sanitizing", () => {
    typesetMath(root);
    expect(root.querySelectorAll(".katex")).toHaveLength(3);
    expect(root.querySelector(".katex-display")).not.toBeNull();
  });
});

describe("heading ids", () => {
  it("are GitHub-style, unique, and survive sanitizing", () => {
    const root = render(
      ["# Title", "## A & B", "## foo", "## foo", "## foo-1", "## links"].join("\n\n"),
    );
    const ids = [...root.querySelectorAll("h1, h2")].map((heading) => heading.id);
    expect(ids).toEqual(["title", "a--b", "foo", "foo-1", "foo-1-1", "links"]);
  });
});

describe("GitHub alerts", () => {
  it("turns a quote with a [!TYPE] first line into a titled callout", () => {
    const root = render("> [!warning]\n> Rotate the **keys**.\n\n> [!TIP]\n>\n> Second paragraph.");
    const alerts = root.querySelectorAll(".lm-alert");
    expect(alerts).toHaveLength(2);
    expect(alerts[0].className).toBe("lm-alert lm-alert-warning");
    expect(alerts[0].querySelector(".lm-alert-title")?.textContent).toBe("Warning");
    expect(alerts[0].querySelector(".lm-alert-title svg")).not.toBeNull();
    expect(alerts[0].querySelector("p:not(.lm-alert-title)")?.innerHTML).toBe(
      "Rotate the <strong>keys</strong>.",
    );
    expect(alerts[1].querySelectorAll("p")).toHaveLength(2);
    expect(root.querySelector("blockquote")).toBeNull();
    expect(root.textContent).not.toContain("[!");
  });

  it("drops the line break after a marker with trailing spaces", () => {
    const root = render("> [!NOTE]  \n> Body text.");
    const body = root.querySelector(".lm-alert p:not(.lm-alert-title)")!;
    expect(body.innerHTML).toBe("Body text.");
  });

  it("leaves other quotes alone", () => {
    const root = render(
      [
        "> [!NOTE] text on the marker line",
        "> [!UNKNOWN]\n> x",
        "> > [!NOTE]\n> > nested",
        "> \\[!NOTE]\n> escaped marker",
        "> [!NOTE]",
        "> [!TIP]\n>",
      ].join("\n\n"),
    );
    expect(root.querySelector(".lm-alert")).toBeNull();
    expect(root.querySelectorAll(":scope > blockquote")).toHaveLength(6);
  });
});

describe("buildToc", () => {
  it("nests H1-H3 by level and uses the heading ids", () => {
    const root = render(
      ["# Top", "## A", "### A1", "#### Skipped", "## B", "### B1", "# Second", "### Deep"].join("\n\n"),
    );
    const shape = (nodes: TocNode[]): unknown =>
      nodes.map((node) => [node.heading.id, node.text, shape(node.children)]);
    expect(shape(buildToc(root))).toEqual([
      ["top", "Top", [
        ["a", "A", [["a1", "A1", []]]],
        ["b", "B", [["b1", "B1", []]]],
      ]],
      ["second", "Second", [["deep", "Deep", []]]],
    ]);
  });

  it("leaves out footnote headings", () => {
    const root = render("## Intro\n\nText.[^1]\n\n[^1]: Note.");
    expect(buildToc(root).map((node) => node.heading.id)).toEqual(["intro"]);
  });

  it("reads typeset math as text, not TeX", () => {
    const root = render(
      [
        "## Lifetime $t \\le 24\\,\\text{h}$",
        "## Odds $p = 1 - 10^{-6}$",
        "## Scripts $x_i^2 + y_{n+1} = -z$",
        "## Sum $\\sum_{k=1}^{n} k$",
      ].join("\n\n"),
    );
    typesetMath(root);
    expect(buildToc(root).map((node) => node.text)).toEqual([
      "Lifetime t ≤ 24 h",
      "Odds p = 1 − 10^(−6)",
      "Scripts x_i^2 + y_(n + 1) = −z",
      "Sum ∑_(k = 1)^n k",
    ]);
  });

  it("is empty when the document has no H1-H3", () => {
    expect(buildToc(render("Just text.\n\n#### Small heading"))).toEqual([]);
  });
});

describe("table controls", () => {
  const table = "| A | B |\n| - | - |\n| 1 | 2 |";
  const labels = (block: Element) =>
    [...block.querySelectorAll(".lm-controls button")].map((button) => button.ariaLabel);

  it("adds Widen to top-level tables only, and Fullscreen to all", () => {
    const root = render(`${table}\n\n- Item\n\n  ${table.replace(/\n/g, "\n  ")}`);
    addTableControls(root);
    const [top, nested] = root.querySelectorAll(".lm-table");
    expect(top.parentElement).toBe(root);
    expect(top.querySelector(":scope > .table-scroll > table")).not.toBeNull();
    expect(labels(top)).toEqual(["Widen", "Fullscreen"]);
    expect(nested.closest("li")).not.toBeNull();
    expect(labels(nested)).toEqual(["Fullscreen"]);
  });

  it("toggles widening and fullscreen", () => {
    const root = render(`Text.\n\n${table}`);
    document.body.replaceChildren(root);
    addTableControls(root);
    const block = root.querySelector<HTMLElement>(".lm-table")!;
    const [widen, fullscreen] = block.querySelectorAll("button");

    widen.click();
    expect(block.classList.contains("is-widened")).toBe(true);
    expect(widen.getAttribute("aria-pressed")).toBe("true");
    widen.click();
    expect(block.classList.contains("is-widened")).toBe(false);

    fullscreen.click();
    expect(block.classList.contains("is-fullscreen")).toBe(true);
    expect(root.querySelector("p")!.hasAttribute("inert")).toBe(true);
    expect(document.activeElement).toBe(block.querySelector(".table-scroll"));
    // Closing waits for its animation.
    vi.useFakeTimers();
    window.matchMedia = (() => ({ matches: false })) as unknown as typeof window.matchMedia;
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    expect(block.classList.contains("is-leaving")).toBe(true);
    vi.runAllTimers();
    vi.useRealTimers();
    expect(block.classList.contains("is-fullscreen")).toBe(false);
    expect(root.querySelector("p")!.hasAttribute("inert")).toBe(false);
    expect(document.activeElement).toBe(fullscreen);
  });
});
