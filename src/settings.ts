/*
 * Author: Jamius Siam
 * Since: 08/12/2026
 */

import { getSynced, setSynced } from "./platform/ext";

export const WIDTHS = {
  narrow: { label: "Narrow", css: "640px" },
  medium: { label: "Medium", css: "800px" },
  wide: { label: "Wide", css: "1000px" },
  ultrawide: { label: "Ultrawide", css: "1280px" },
  full: { label: "Full", css: "100%" },
} as const;

export type Width = keyof typeof WIDTHS;

export async function loadDefaultWidth(): Promise<Width> {
  const { defaultWidth } = await getSynced({ defaultWidth: "medium" });
  return Object.hasOwn(WIDTHS, defaultWidth) ? (defaultWidth as Width) : "medium";
}

export function saveDefaultWidth(width: Width): Promise<void> {
  return setSynced({ defaultWidth: width });
}

// Fills a <select> with the width presets.
export function fillWidthSelect(select: HTMLSelectElement, value: Width): void {
  for (const [key, { label }] of Object.entries(WIDTHS)) {
    select.add(new Option(label, key));
  }
  select.value = value;
}
