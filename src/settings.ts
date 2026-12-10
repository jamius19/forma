/*
 * Author: Jamius Siam
 * Since: 08/12/2026
 */

import { getSynced, setSynced } from "./platform/ext";
import type { ThemeChoice } from "./theme";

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

export const THEMES: Record<ThemeChoice, string> = {
  system: "System",
  light: "Light",
  dark: "Dark",
};

export async function loadDefaultTheme(): Promise<ThemeChoice> {
  const { defaultTheme } = await getSynced({ defaultTheme: "system" });
  return Object.hasOwn(THEMES, defaultTheme) ? (defaultTheme as ThemeChoice) : "system";
}

export function saveDefaultTheme(theme: ThemeChoice): Promise<void> {
  return setSynced({ defaultTheme: theme });
}

// Table of contents on wide windows: a sidebar beside the text, or the drawer that narrow
// windows use.
export const TOC_MODES = {
  sidebar: "Sidebar",
  drawer: "Drawer",
} as const;

export type TocMode = keyof typeof TOC_MODES;

export async function loadTocMode(): Promise<TocMode> {
  const { tocMode } = await getSynced({ tocMode: "sidebar" });
  return Object.hasOwn(TOC_MODES, tocMode) ? (tocMode as TocMode) : "sidebar";
}

export function saveTocMode(mode: TocMode): Promise<void> {
  return setSynced({ tocMode: mode });
}

// How much wider the Widen button makes a table or diagram, in percent of the text width.
export const WIDEN_PERCENTS = [25, 50, 75, 100] as const;

export async function loadWidenPercent(): Promise<number> {
  const { widenPercent } = await getSynced({ widenPercent: 25 });
  return (WIDEN_PERCENTS as readonly number[]).includes(widenPercent) ? widenPercent : 25;
}

export function saveWidenPercent(percent: number): Promise<void> {
  return setSynced({ widenPercent: percent });
}

// Fills a <select> with the width presets.
export function fillWidthSelect(select: HTMLSelectElement, value: Width): void {
  for (const [key, { label }] of Object.entries(WIDTHS)) {
    select.add(new Option(label, key));
  }
  select.value = value;
}
