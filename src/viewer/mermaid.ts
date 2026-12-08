/*
 * Author: Jamius Siam
 * Since: 08/12/2026
 */

import mermaid from "mermaid";
import { Maximize2, RotateCcw, X, ZoomIn, ZoomOut } from "lucide";
import { currentTheme } from "../theme";
import { element, iconButton, setIcon } from "../ui";

const MIN_SCALE = 0.25;
const MAX_SCALE = 8;
const STEP = 1.25;
const PAN_STEP = 40;

interface Diagram {
  source: string;
  canvas: HTMLElement;
}

const diagrams: Diagram[] = [];
let renderCount = 0;
let generation = 0;

// Replaces each `div.mermaid` placeholder (made by render.ts) with a zoomable diagram figure.
export async function renderDiagrams(root: ParentNode): Promise<void> {
  for (const placeholder of root.querySelectorAll<HTMLElement>("div.mermaid")) {
    const diagram = createDiagram(placeholder.textContent ?? "", placeholder);
    diagrams.push(diagram);
  }
  // Mermaid measures label text, so the page fonts must be ready first.
  await document.fonts.ready;
  await redrawDiagrams();
}

// Renders every diagram with the active theme. Called again when the theme changes.
// securityLevel "strict" makes Mermaid sanitize labels and block click handlers in the SVG.
// A newer redraw (quick theme toggles) makes older ones stop.
export async function redrawDiagrams(): Promise<void> {
  const current = ++generation;
  mermaid.initialize({
    startOnLoad: false,
    securityLevel: "strict",
    suppressErrorRendering: true,
    theme: currentTheme() === "dark" ? "dark" : "neutral",
    fontFamily: getComputedStyle(document.body).fontFamily,
  });

  for (const { source, canvas } of diagrams) {
    try {
      const { svg } = await mermaid.render(`lm-mermaid-${renderCount++}`, source);
      if (current !== generation) {
        return;
      }
      canvas.innerHTML = svg;
      addVerticalSpace(canvas.querySelector("svg"));
    } catch (error) {
      if (current !== generation) {
        return;
      }
      const message = element("pre", "lm-diagram-error");
      message.textContent = `Mermaid error: ${error instanceof Error ? error.message : error}\n\n${source}`;
      canvas.replaceChildren(message);
    }
  }
}

// Makes the diagram's box 35% taller: half of the extra space above, half below. The drawing
// keeps its size.
function addVerticalSpace(svg: SVGSVGElement | null): void {
  const box = svg?.viewBox.baseVal;
  if (!svg || !box || box.height === 0) {
    return;
  }
  const extra = box.height * 0.35;
  svg.setAttribute(
    "viewBox",
    `${box.x} ${box.y - extra / 2} ${box.width} ${box.height + extra}`
  );
  // A fixed height (in px, not %) must grow too, or the drawing would shrink.
  const height = svg.getAttribute("height") ?? "";
  if (/^\d+(\.\d+)?(px)?$/.test(height)) {
    svg.setAttribute("height", String(Number.parseFloat(height) * 1.35));
  }
}

function createDiagram(source: string, placeholder: HTMLElement): Diagram {
  const figure = element("figure", "lm-diagram");
  const viewport = element("div", "lm-diagram-viewport");
  const canvas = element("div", "lm-diagram-canvas");
  const controls = element("div", "lm-diagram-controls");

  viewport.tabIndex = 0;
  viewport.setAttribute("role", "group");
  viewport.setAttribute(
    "aria-label",
    "Mermaid diagram. Zoom with Ctrl + scroll or the + and - keys. Pan with arrow keys or drag.",
  );
  viewport.append(canvas);

  let scale = 1;
  let x = 0;
  let y = 0;
  const isFullscreen = () => figure.classList.contains("is-fullscreen");

  const apply = () => {
    canvas.style.transform = `translate(${x}px, ${y}px) scale(${scale})`;
    figure.classList.toggle("is-zoomed", scale !== 1);
  };

  // Zooms so the point under (clientX, clientY) stays in place. The canvas uses
  // transform-origin 0 0, so its bounding box left/top already include the translation.
  const zoomAt = (factor: number, clientX: number, clientY: number) => {
    const next = Math.min(MAX_SCALE, Math.max(MIN_SCALE, scale * factor));
    const box = canvas.getBoundingClientRect();
    x += (clientX - box.left) * (1 - next / scale);
    y += (clientY - box.top) * (1 - next / scale);
    scale = next;
    apply();
  };

  const zoomCenter = (factor: number) => {
    const box = viewport.getBoundingClientRect();
    zoomAt(factor, box.left + box.width / 2, box.top + box.height / 2);
  };

  const reset = () => {
    scale = 1;
    x = 0;
    y = 0;
    apply();
  };

  const zoomOut = iconButton(ZoomOut, "Zoom out");
  const zoomIn = iconButton(ZoomIn, "Zoom in");
  const resetButton = iconButton(RotateCcw, "Reset zoom");
  const fullscreen = iconButton(Maximize2, "Fullscreen");

  // While fullscreen, everything else on the page is inert, so focus stays in the diagram.
  let inertNodes: Element[] = [];
  const setFullscreen = (on: boolean) => {
    for (const node of inertNodes) {
      node.removeAttribute("inert");
    }
    inertNodes = [];
    let node: Element = figure;
    while (on && node !== document.body && node.parentElement) {
      for (const sibling of node.parentElement.children) {
        if (sibling !== node && !sibling.hasAttribute("inert")) {
          sibling.setAttribute("inert", "");
          inertNodes.push(sibling);
        }
      }
      node = node.parentElement;
    }
    figure.classList.toggle("is-fullscreen", on);
    document.documentElement.classList.toggle("lm-locked", on);
    setIcon(fullscreen, on ? X : Maximize2, on ? "Exit fullscreen" : "Fullscreen");
    reset();
    (on ? viewport : fullscreen).focus();
  };

  zoomOut.onclick = () => zoomCenter(1 / STEP);
  zoomIn.onclick = () => zoomCenter(STEP);
  resetButton.onclick = reset;
  fullscreen.onclick = () => setFullscreen(!isFullscreen());
  controls.append(zoomOut, zoomIn, resetButton, fullscreen);

  // Inline, a plain wheel scrolls the page; Ctrl/Cmd + wheel (and trackpad pinch) zooms.
  // In fullscreen there is no page to scroll, so any wheel zooms.
  viewport.addEventListener(
    "wheel",
    (event) => {
      if (!(event.ctrlKey || event.metaKey || isFullscreen())) {
        return;
      }
      event.preventDefault();
      // deltaMode: 0 = pixels, 1 = lines (Firefox), 2 = pages.
      const unit = [1, 16, viewport.clientHeight][event.deltaMode] ?? 1;
      zoomAt(Math.exp(-event.deltaY * unit * 0.002), event.clientX, event.clientY);
    },
    { passive: false },
  );

  viewport.addEventListener("pointerdown", (event) => {
    if (event.button !== 0 || !(scale !== 1 || isFullscreen())) {
      return;
    }
    const startX = event.clientX - x;
    const startY = event.clientY - y;
    viewport.setPointerCapture(event.pointerId);
    figure.classList.add("is-panning");

    viewport.onpointermove = (move) => {
      x = move.clientX - startX;
      y = move.clientY - startY;
      apply();
    };
    viewport.onpointerup = viewport.onpointercancel = () => {
      viewport.onpointermove = null;
      figure.classList.remove("is-panning");
    };
  });

  viewport.addEventListener("keydown", (event) => {
    const pan: Record<string, [number, number]> = {
      ArrowLeft: [PAN_STEP, 0],
      ArrowRight: [-PAN_STEP, 0],
      ArrowUp: [0, PAN_STEP],
      ArrowDown: [0, -PAN_STEP],
    };
    if (event.key === "+" || event.key === "=") {
      zoomCenter(STEP);
    } else if (event.key === "-") {
      zoomCenter(1 / STEP);
    } else if (event.key === "0") {
      reset();
    } else if (event.key in pan && (scale !== 1 || isFullscreen())) {
      x += pan[event.key][0];
      y += pan[event.key][1];
      apply();
    } else {
      return;
    }
    event.preventDefault();
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && isFullscreen()) {
      setFullscreen(false);
    }
  });

  figure.append(viewport, controls);
  placeholder.replaceWith(figure);
  return { source, canvas };
}
