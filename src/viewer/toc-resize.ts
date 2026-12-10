/*
 * Author: Jamius Siam
 * Since: 08/12/2026
 */

import { setLocal } from "../platform/ext";
import { element } from "../ui";

// Width limits in rem. Docked, the content column keeps at least CONTENT_MIN beside the
// sidebar. The drawer keeps DRAWER_GAP of the page visible beside it.
const MIN = 14;
const MAX = 36;
const CONTENT_MIN = 20;
// Space around the sidebar and content: 2rem from --toc-space plus 5rem of page padding.
const CHROME = 7;
const DRAWER_GAP = 3;
// Arrow keys change the width by 1rem.
const KEY_STEPS: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1 };

function rem(): number {
  return parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
}

interface ResizeMode {
  // Custom property on <html> and storage.local key for the width.
  property: string;
  key: string;
  defaultWidth: number;
  // Stored values above this are old px values or junk.
  maxStored: number;
  max: () => number;
}

// The docked sidebar and the drawer keep separate widths.
const MODES = {
  sidebar: {
    property: "--toc-width",
    key: "tocWidth",
    defaultWidth: 20,
    maxStored: MAX,
    max: () => Math.min(MAX, innerWidth / rem() - CONTENT_MIN - CHROME),
  },
  drawer: {
    property: "--toc-drawer-width",
    key: "tocDrawerWidth",
    defaultWidth: 27,
    maxStored: 200,
    max: () => innerWidth / rem() - DRAWER_GAP,
  },
} satisfies Record<string, ResizeMode>;

// Adds a drag handle on the right edge of the docked sidebar or the drawer (viewer.css shows
// the one for the current mode). The width is kept in rem (the root font size changes at
// 1920px) in a custom property on <html>; 0 means the default. It is saved to storage.local
// after a drag that moved, an arrow key, or a reset (double-click).
export function addResizer(
  nav: HTMLElement,
  savedWidth: unknown,
  modeName: keyof typeof MODES = "sidebar",
): void {
  const mode: ResizeMode = MODES[modeName];
  const handle = element("div", "lm-toc-resize");
  handle.dataset.mode = modeName;
  handle.tabIndex = 0;
  handle.setAttribute("role", "separator");
  handle.setAttribute("aria-orientation", "vertical");
  handle.setAttribute("aria-label", "Resize table of contents");
  nav.append(handle);

  // Values above maxStored are old px values or junk: use the default.
  let width =
    typeof savedWidth === "number" && savedWidth > 0 && savedWidth <= mode.maxStored
      ? savedWidth
      : 0;

  // Clamps against the current window, so it also runs on window resize. Returns the rem used.
  const apply = (): number => {
    const max = Math.max(MIN, mode.max());
    const value =
      Math.round(Math.min(max, Math.max(MIN, width || mode.defaultWidth)) * 100) / 100;
    document.documentElement.style.setProperty(mode.property, `${value}rem`);
    handle.setAttribute("aria-valuemin", String(MIN));
    handle.setAttribute("aria-valuemax", String(Math.round(max * 100) / 100));
    handle.setAttribute("aria-valuenow", String(value));
    handle.setAttribute("aria-valuetext", `${value} rem`);
    return value;
  };

  const save = (value: number) => {
    width = value;
    setLocal({ [mode.key]: value });
  };

  handle.addEventListener("pointerdown", (down) => {
    if (down.button !== 0) {
      return;
    }
    down.preventDefault();
    handle.setPointerCapture(down.pointerId);
    document.documentElement.classList.add("lm-toc-resizing");
    const before = width;
    const startWidth = apply();
    let moved = false;
    let frame = 0;

    const onMove = (move: PointerEvent) => {
      moved = true;
      width = startWidth + (move.clientX - down.clientX) / rem();
      frame ||= requestAnimationFrame(() => {
        frame = 0;
        apply();
      });
    };
    // Esc cancels the drag.
    const onKey = (key: KeyboardEvent) => {
      if (key.key === "Escape") {
        moved = false;
        handle.releasePointerCapture(down.pointerId);
      }
    };

    handle.addEventListener("pointermove", onMove);
    document.addEventListener("keydown", onKey);
    // Fires once on pointerup, pointercancel or release, and ends this drag only.
    handle.addEventListener(
      "lostpointercapture",
      () => {
        handle.removeEventListener("pointermove", onMove);
        document.removeEventListener("keydown", onKey);
        cancelAnimationFrame(frame);
        document.documentElement.classList.remove("lm-toc-resizing");
        if (moved) {
          save(apply());
        } else {
          width = before;
          apply();
        }
      },
      { once: true },
    );
  });

  handle.addEventListener("dblclick", () => {
    width = 0;
    apply();
    setLocal({ [mode.key]: 0 });
  });

  handle.addEventListener("keydown", (event) => {
    const step = KEY_STEPS[event.key];
    if (step) {
      event.preventDefault();
      width = apply() + step;
      save(apply());
    }
  });

  addEventListener("resize", apply, { passive: true });
  apply();
}
