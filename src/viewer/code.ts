/*
 * Author: Jamius Siam
 * Since: 10/12/2026
 */

import { Check, ClipboardCopy } from "lucide";
import { element, iconButton, setIcon } from "../ui";

// Puts each code block (made by render.ts) in a block with a Copy button in the top-right
// corner, outside the horizontal scroll. After a copy the icon is a check for 2 seconds.
export function addCodeCopy(root: HTMLElement): void {
  for (const pre of root.querySelectorAll<HTMLElement>("pre:has(> code.hljs)")) {
    const block = element("div", "lm-code");
    const button = iconButton(ClipboardCopy, "Copy code");
    button.classList.add("lm-code-copy");
    let timer = 0;
    button.onclick = async () => {
      const code = pre.querySelector("code")!.textContent ?? "";
      try {
        await navigator.clipboard.writeText(code.replace(/\n$/, ""));
      } catch {
        return;
      }
      setIcon(button, Check, "Copied");
      button.classList.add("is-copied");
      clearTimeout(timer);
      timer = window.setTimeout(() => {
        setIcon(button, ClipboardCopy, "Copy code");
        button.classList.remove("is-copied");
      }, 2000);
    };
    pre.replaceWith(block);
    block.append(pre, button);
  }
}
