/*
 * Author: Jamius Siam
 * Since: 10/12/2026
 */

import { describe, expect, it, vi } from "vitest";
import { renderMarkdown } from "../src/viewer/render";
import { addCodeCopy } from "../src/viewer/code";

describe("addCodeCopy", () => {
  it("wraps code blocks with a button that copies the code without the last newline", async () => {
    const root = document.createElement("article");
    renderMarkdown("```js\nconst a = 1;\n```\n\nText with `inline` code.", root);
    addCodeCopy(root);

    const blocks = root.querySelectorAll(".lm-code");
    expect(blocks).toHaveLength(1);
    const button = blocks[0].querySelector<HTMLButtonElement>(".lm-code-copy")!;

    const writeText = vi.fn(async () => {});
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    button.click();
    await vi.waitFor(() => expect(button.classList.contains("is-copied")).toBe(true));
    expect(writeText).toHaveBeenCalledWith("const a = 1;");
    expect(button.getAttribute("aria-label")).toBe("Copied");
  });
});
