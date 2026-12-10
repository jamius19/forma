/*
 * Author: Jamius Siam
 * Since: 10/12/2026
 */

import { describe, expect, it } from "vitest";
import { findRanges } from "../src/viewer/find";

function root(html: string): HTMLElement {
  const article = document.createElement("article");
  article.innerHTML = html;
  document.body.replaceChildren(article);
  return article;
}

const found = (html: string, pattern: RegExp) =>
  findRanges(root(html), pattern).map((range) => range.toString());

describe("findRanges", () => {
  it("matches a regular expression across inline elements", () => {
    expect(found("<p>Some <strong>bold</strong> text</p>", /some b\w+/i)).toEqual(["Some bold"]);
    expect(found("<p>a1 b22 c333</p>", /\d+/)).toEqual(["1", "22", "333"]);
  });

  it("puts a line break between blocks", () => {
    expect(found("<p>end</p><p>start</p>", /endstart/)).toEqual([]);
    expect(found("<p>end</p><p>start</p>", /end.start/)).toEqual([]);
    expect(found("<p>end</p><p>start</p>", /end\nstart/)).toEqual(["endstart"]);
  });

  it("skips hidden math, diagrams and buttons, and blank matches", () => {
    const html =
      '<p>x <span class="katex-mathml">mathml</span><button>mathbutton</button>math</p><p>a  b</p>';
    expect(found(html, /math\w*/)).toEqual(["math"]);
    expect(found(html, /\s+/)).toEqual([]);
  });
});
