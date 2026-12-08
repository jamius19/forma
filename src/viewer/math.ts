/*
 * Author: Jamius Siam
 * Since: 08/12/2026
 */

import katex from "katex";
import "katex/dist/katex.min.css";

// Typesets the `.math` placeholders made by render.ts. KaTeX reads the TeX as plain text and
// runs with trust: false, so commands like \href or \includegraphics stay disabled.
export function typesetMath(root: ParentNode): void {
  for (const element of root.querySelectorAll<HTMLElement>(".math")) {
    katex.render(
      element.textContent ?? "",
      element,
      {
        displayMode: element.dataset.display === "block",
        throwOnError: false,
        trust: false,
      },
    );
  }
}
