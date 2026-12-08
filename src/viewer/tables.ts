/*
 * Author: Jamius Siam
 * Since: 09/12/2026
 */

import { element } from "../ui";
import { fullscreenButton, widenButton } from "./controls";

// Puts each table's scroll box (made by render.ts) in a block with a Fullscreen button, and a
// Widen button for top-level tables. Nested tables (in lists or quotes) do not widen.
export function addTableControls(root: HTMLElement): void {
  for (const scroll of root.querySelectorAll<HTMLElement>(".table-scroll")) {
    const block = element("div", "lm-table");
    const controls = element("div", "lm-controls");
    if (scroll.parentElement === root) {
      controls.append(widenButton(block));
    }
    // Focus target in fullscreen, so the arrow keys scroll the table.
    scroll.tabIndex = -1;
    controls.append(fullscreenButton(block, scroll));
    scroll.replaceWith(block);
    block.append(scroll, controls);
  }
}
