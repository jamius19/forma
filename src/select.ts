/*
 * Author: Jamius Siam
 * Since: 10/12/2026
 */

import { Check, ChevronDown } from "lucide";
import { element, icon } from "./ui";

let count = 0;

// Replaces a <select>'s browser dropdown with a shadcn-style one: a trigger button in its
// place and a list in <body>. The <select> stays in the page, hidden, and keeps the value:
// picking an option sets it and fires "change", so code that reads value and listens for
// change works as before. Call it after the <select> is filled and in the page.
export function enhanceSelect(select: HTMLSelectElement): void {
  const id = `lm-select-${++count}`;
  const trigger = element("button", `${select.className} lm-select-trigger`);
  trigger.type = "button";
  trigger.id = `${id}-trigger`;
  trigger.setAttribute("aria-haspopup", "listbox");
  trigger.setAttribute("aria-expanded", "false");
  trigger.setAttribute("aria-controls", `${id}-list`);
  for (const name of ["aria-label", "title"]) {
    const value = select.getAttribute(name);
    if (value) {
      trigger.setAttribute(name, value);
    }
  }
  // A <label for> the select names and focuses the trigger instead.
  const label = select.id && document.querySelector<HTMLLabelElement>(`label[for="${select.id}"]`);
  if (label) {
    label.htmlFor = trigger.id;
  }
  const current = element("span", "lm-select-value");
  trigger.append(current, icon(ChevronDown));
  const sync = () => {
    current.textContent = select.selectedOptions[0]?.text ?? "";
  };
  sync();
  select.hidden = true;
  select.after(trigger);

  const list = element("div", "lm-select-list");
  list.id = `${id}-list`;
  list.setAttribute("role", "listbox");
  const items = [...select.options].map((option) => {
    const item = element("div", "lm-select-item");
    item.setAttribute("role", "option");
    item.tabIndex = -1;
    item.dataset.value = option.value;
    item.append(option.text, icon(Check));
    // Hover highlights like the keyboard: the highlighted item has focus.
    item.addEventListener("pointermove", () => item.focus());
    item.addEventListener("click", () => choose(option.value));
    list.append(item);
    return item;
  });

  const isOpen = () => trigger.getAttribute("aria-expanded") === "true";
  let closeTimer = 0;

  const onOutside = (event: Event) => {
    const target = event.target as Node;
    if (!list.contains(target) && !trigger.contains(target)) {
      close(false);
    }
  };
  // Scrolling the page or resizing would leave the list behind the trigger.
  const onMove = (event: Event) => {
    if (event.target !== list) {
      close(false);
    }
  };

  // Below the trigger, or above it when there is no room, kept inside the window.
  const open = () => {
    clearTimeout(closeTimer);
    for (const item of items) {
      item.setAttribute("aria-selected", String(item.dataset.value === select.value));
    }
    const rect = trigger.getBoundingClientRect();
    list.style.fontSize = getComputedStyle(trigger).fontSize;
    list.style.width = `${rect.width}px`;
    list.classList.remove("is-closing");
    document.body.append(list);
    const { offsetWidth: width, offsetHeight: height } = list;
    const below = rect.bottom + 4 + height <= innerHeight - 8;
    list.classList.toggle("is-above", !below);
    list.style.left = `${Math.max(8, Math.min(rect.left, innerWidth - width - 8))}px`;
    list.style.top = `${below ? rect.bottom + 4 : rect.top - 4 - height}px`;
    trigger.setAttribute("aria-expanded", "true");
    (items.find((item) => item.dataset.value === select.value) ?? items[0])?.focus();
    addEventListener("pointerdown", onOutside, true);
    addEventListener("scroll", onMove, true);
    addEventListener("resize", onMove);
  };

  // The list fades out (120ms, see base.css), then leaves the page.
  const close = (refocus: boolean) => {
    if (!isOpen()) {
      return;
    }
    trigger.setAttribute("aria-expanded", "false");
    removeEventListener("pointerdown", onOutside, true);
    removeEventListener("scroll", onMove, true);
    removeEventListener("resize", onMove);
    if (refocus) {
      trigger.focus();
    }
    list.classList.add("is-closing");
    closeTimer = window.setTimeout(() => list.remove(), 120);
  };

  const choose = (value: string) => {
    if (value !== select.value) {
      select.value = value;
      sync();
      select.dispatchEvent(new Event("change"));
    }
    close(true);
  };

  trigger.addEventListener("click", () => (isOpen() ? close(true) : open()));
  trigger.addEventListener("keydown", (event) => {
    if ((event.key === "ArrowDown" || event.key === "ArrowUp") && !isOpen()) {
      event.preventDefault();
      open();
    }
  });

  list.addEventListener("keydown", (event) => {
    const index = items.indexOf(document.activeElement as HTMLDivElement);
    const moves: Record<string, number> = {
      ArrowDown: index + 1,
      ArrowUp: index - 1,
      Home: 0,
      End: items.length - 1,
    };
    if (event.key in moves) {
      event.preventDefault();
      items[Math.max(0, Math.min(items.length - 1, moves[event.key]))].focus();
    } else if ((event.key === "Enter" || event.key === " ") && index >= 0) {
      event.preventDefault();
      choose(items[index].dataset.value!);
    } else if (event.key === "Escape" || event.key === "Tab") {
      // Esc closes the list only, not a search or the TOC drawer.
      event.preventDefault();
      event.stopPropagation();
      close(true);
    }
  });
  list.addEventListener("focusout", (event) => {
    const next = event.relatedTarget as Node | null;
    if (next && !list.contains(next) && next !== trigger) {
      close(false);
    }
  });
}
