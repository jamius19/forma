/*
 * Author: Jamius Siam
 * Since: 08/12/2026
 */

import { ChevronsRight, Code, FileText, Monitor, Moon, SlidersHorizontal, Sun } from "lucide";
import { setLocal } from "../platform/ext";
import { fillWidthSelect, type Width } from "../settings";
import type { ThemeChoice } from "../theme";
import { enhanceSelect } from "../select";
import { element, iconButton, setIcon } from "../ui";

interface ToolbarOptions {
  width: Width;
  theme: ThemeChoice;
  collapsed: boolean;
  onWidth: (width: Width) => void;
  onTheme: (theme: ThemeChoice) => void;
  onRaw: (raw: boolean) => void;
}

// Width, theme and raw view apply to this tab only (the defaults come from the settings
// page). Only the collapsed state is stored.
export function createToolbar(options: ToolbarOptions): HTMLElement {
  const toolbar = element("div", "lm-toolbar");
  const items = element("div", "lm-toolbar-items");
  toolbar.setAttribute("role", "toolbar");
  toolbar.setAttribute("aria-label", "Forma");
  items.id = "lm-toolbar-items";

  const width = element("select", "lm-select");
  width.setAttribute("aria-label", "Content width");
  width.title = "Content width";
  fillWidthSelect(width, options.width);
  width.onchange = () => options.onWidth(width.value as Width);

  const themes = element("div", "lm-segmented");
  themes.setAttribute("role", "group");
  themes.setAttribute("aria-label", "Theme");
  const themeChoices = [
    ["system", Monitor, "System theme"],
    ["light", Sun, "Light theme"],
    ["dark", Moon, "Dark theme"],
  ] as const;
  for (const [theme, node, label] of themeChoices) {
    const button = iconButton(node, label);
    button.dataset.theme = theme;
    button.setAttribute("aria-pressed", String(theme === options.theme));
    button.onclick = () => {
      for (const other of themes.children) {
        other.setAttribute("aria-pressed", String(other === button));
      }
      options.onTheme(theme);
    };
    themes.append(button);
  }

  let raw = false;
  const rawButton = iconButton(Code, "Show raw markdown");
  rawButton.setAttribute("aria-pressed", "false");
  rawButton.onclick = () => {
    raw = !raw;
    rawButton.setAttribute("aria-pressed", String(raw));
    setIcon(rawButton, raw ? FileText : Code, raw ? "Show rendered markdown" : "Show raw markdown");
    options.onRaw(raw);
  };

  const toggle = iconButton(ChevronsRight, "");
  toggle.setAttribute("aria-controls", items.id);
  const setCollapsed = (collapsed: boolean) => {
    // Collapsed items use visibility: hidden (see viewer.css), so they can animate and are
    // still out of the tab order.
    toolbar.classList.toggle("is-collapsed", collapsed);
    toggle.setAttribute("aria-expanded", String(!collapsed));
    setIcon(
      toggle,
      collapsed ? SlidersHorizontal : ChevronsRight,
      collapsed ? "Expand toolbar" : "Collapse toolbar",
    );
  };
  toggle.onclick = () => {
    const collapsed = !toolbar.classList.contains("is-collapsed");
    setCollapsed(collapsed);
    setLocal({ toolbarCollapsed: collapsed });
  };

  items.append(width, themes, rawButton);
  toolbar.append(items, toggle);
  enhanceSelect(width);
  setCollapsed(options.collapsed);
  return toolbar;
}
