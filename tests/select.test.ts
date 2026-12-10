/*
 * Author: Jamius Siam
 * Since: 10/12/2026
 */

import { describe, expect, it } from "vitest";
import { enhanceSelect } from "../src/select";

function setup() {
  document.body.innerHTML =
    '<label for="pick">Pick</label><select id="pick" class="lm-select">' +
    '<option value="a">Alpha</option><option value="b" selected>Beta</option>' +
    '<option value="c">Gamma</option></select>';
  const select = document.querySelector("select")!;
  const changes: string[] = [];
  select.onchange = () => changes.push(select.value);
  enhanceSelect(select);
  const trigger = document.querySelector<HTMLButtonElement>(".lm-select-trigger")!;
  return { select, trigger, changes };
}

const key = (target: Element, key: string) =>
  target.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true }));

describe("enhanceSelect", () => {
  it("hides the select and shows its value on a labelled trigger", () => {
    const { select, trigger } = setup();
    expect(select.hidden).toBe(true);
    expect(trigger.textContent).toBe("Beta");
    expect(document.querySelector("label")!.htmlFor).toBe(trigger.id);
  });

  it("picks an option with a click, sets the select and fires change", () => {
    const { select, trigger, changes } = setup();
    trigger.click();
    expect(trigger.getAttribute("aria-expanded")).toBe("true");
    const items = document.querySelectorAll<HTMLElement>(".lm-select-item");
    expect(items[1].getAttribute("aria-selected")).toBe("true");
    items[2].click();
    expect(select.value).toBe("c");
    expect(trigger.textContent).toBe("Gamma");
    expect(changes).toEqual(["c"]);
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
  });

  it("moves with the arrow keys, picks with Enter and closes with Esc", () => {
    const { select, trigger, changes } = setup();
    key(trigger, "ArrowDown");
    const list = document.querySelector(".lm-select-list")!;
    expect(document.activeElement!.textContent).toBe("Beta");
    key(list, "ArrowUp");
    expect(document.activeElement!.textContent).toBe("Alpha");
    key(list, "Enter");
    expect(select.value).toBe("a");
    expect(document.activeElement).toBe(trigger);

    trigger.click();
    key(list, "Escape");
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
    expect(changes).toEqual(["a"]);
  });
});
