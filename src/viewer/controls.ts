/*
 * Author: Jamius Siam
 * Since: 09/12/2026
 */

import { FoldHorizontal, Maximize2, UnfoldHorizontal, X } from "lucide";
import { iconButton, setIcon } from "../ui";

// Length of the closing animation (lm-fullscreen-out in viewer.css).
const CLOSE_MS = 180;

// Button that shows target over the whole window (class is-fullscreen). Meanwhile everything
// else on the page is inert, so focus stays in target. Esc closes. onToggle runs before the
// focus moves (to focusTarget when opened, back to the button when closed).
export function fullscreenButton(
  target: HTMLElement,
  focusTarget: HTMLElement,
  onToggle: () => void = () => {},
): HTMLButtonElement {
  const button = iconButton(Maximize2, "Fullscreen");
  let inertNodes: Element[] = [];
  // Keeps target's place in the page while it is fixed, so the page behind does not move.
  const placeholder = document.createElement("div");
  const setFullscreen = (on: boolean) => {
    if (on) {
      const style = getComputedStyle(target);
      placeholder.style.height = `${target.offsetHeight}px`;
      placeholder.style.marginBlock = `${style.marginTop} ${style.marginBottom}`;
      target.before(placeholder);
    } else {
      placeholder.remove();
    }
    for (const node of inertNodes) {
      node.removeAttribute("inert");
    }
    inertNodes = [];
    let node: Element = target;
    while (on && node !== document.body && node.parentElement) {
      for (const sibling of node.parentElement.children) {
        if (sibling !== node && !sibling.hasAttribute("inert")) {
          sibling.setAttribute("inert", "");
          inertNodes.push(sibling);
        }
      }
      node = node.parentElement;
    }
    target.classList.toggle("is-fullscreen", on);
    document.documentElement.classList.toggle("lm-locked", on);
    setIcon(button, on ? X : Maximize2, on ? "Exit fullscreen" : "Fullscreen");
    onToggle();
    (on ? focusTarget : button).focus();
  };

  // Opening fades and zooms in by CSS (.is-fullscreen). Closing plays the reverse
  // (.is-leaving) first; with reduced motion it closes at once.
  const close = () => {
    if (target.classList.contains("is-leaving")) {
      return;
    }
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setFullscreen(false);
      return;
    }
    target.classList.add("is-leaving");
    setTimeout(() => {
      target.classList.remove("is-leaving");
      setFullscreen(false);
    }, CLOSE_MS);
  };

  button.onclick = () => (target.classList.contains("is-fullscreen") ? close() : setFullscreen(true));
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && target.classList.contains("is-fullscreen")) {
      close();
    }
  });
  return button;
}

// Toggle that makes target wider than the text (--lm-widen, set from the options page) (class is-widened, see markdown.css).
// The accessible name stays "Widen"; aria-pressed tells the state.
export function widenButton(target: HTMLElement): HTMLButtonElement {
  const button = iconButton(UnfoldHorizontal, "Widen");
  button.classList.add("lm-widen");
  button.setAttribute("aria-pressed", "false");
  button.onclick = () => {
    const on = target.classList.toggle("is-widened");
    setIcon(button, on ? FoldHorizontal : UnfoldHorizontal, "Widen");
    button.title = on ? "Restore width" : "Widen";
    button.setAttribute("aria-pressed", String(on));
  };
  return button;
}
