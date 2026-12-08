/*
 * Author: Jamius Siam
 * Since: 08/12/2026
 */

import { createElement, type IconNode } from "lucide";

export function icon(node: IconNode): SVGElement {
  return createElement(
    node,
    {
      width: 16,
      height: 16,
      "aria-hidden": "true",
    },
  );
}

export function setIcon(button: HTMLButtonElement, node: IconNode, label: string): void {
  button.replaceChildren(icon(node));
  button.title = label;
  button.setAttribute("aria-label", label);
}

export function iconButton(node: IconNode, label: string): HTMLButtonElement {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "lm-icon-button";
  setIcon(button, node, label);
  return button;
}

export function element<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  return node;
}
