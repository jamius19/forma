/*
 * Author: Jamius Siam
 * Since: 10/12/2026
 */

import MiniSearch from "minisearch";
import { describe, expect, it } from "vitest";
import { renderMarkdown } from "../src/viewer/render";
import { collectItems, createIndex, highlight } from "../src/viewer/quick-search";

const SOURCE = [
  "# Setup",
  "Install the package with pnpm.",
  "## Authentication",
  "Users sign in with a token.",
  "- First item about caching",
  "- Second item about logging",
  "# Usage",
  "Run the viewer on any markdown file.",
].join("\n\n");

function items() {
  const article = document.createElement("article");
  renderMarkdown(SOURCE, article);
  return collectItems(article);
}

describe("quick search", () => {
  it("collects headings and blocks with the headings above them", () => {
    const list = items().map(({ kind, title, text, path }) => [kind, title || text, path]);
    expect(list).toEqual([
      ["heading", "Setup", []],
      ["text", "Install the package with pnpm.", ["Setup"]],
      ["heading", "Authentication", ["Setup"]],
      ["text", "Users sign in with a token.", ["Setup", "Authentication"]],
      ["text", "First item about caching", ["Setup", "Authentication"]],
      ["text", "Second item about logging", ["Setup", "Authentication"]],
      ["heading", "Usage", []],
      ["text", "Run the viewer on any markdown file.", ["Usage"]],
    ]);
  });

  it("finds by typo and word start, and ranks headings first", () => {
    const search = createIndex(MiniSearch, items());
    const first = (query: string) => {
      const [result] = search(query);
      return result && (result.item.title || result.item.text);
    };
    expect(first("authentcation")).toBe("Authentication");
    expect(first("cach")).toBe("First item about caching");
    expect(first("usage")).toBe("Usage");
    // No block has both words, so any word may match.
    expect(search("caching logging").length).toBe(2);
    expect(search("zzzz")).toEqual([]);
  });

  it("marks matched terms in a piece of text around the first match", () => {
    const html = (fragment: DocumentFragment) => {
      const div = document.createElement("div");
      div.append(fragment);
      return div.innerHTML;
    };
    expect(html(highlight("Users sign in with a token.", ["token"]))).toBe(
      "Users sign in with a <mark>token</mark>.",
    );
    const long = `${"word ".repeat(60)}target ${"tail ".repeat(60)}`.trim();
    const cut = html(highlight(long, ["target"], 60));
    expect(cut.startsWith("…word")).toBe(true);
    expect(cut).toContain("<mark>target</mark>");
    expect(cut.endsWith("…")).toBe(true);
  });
});
