/*
 * Author: Jamius Siam
 * Since: 08/12/2026
 */

import { Marked, type Tokens, type TokenizerAndRendererExtension } from "marked";
import DOMPurify from "dompurify";
import hljs from "highlight.js/lib/common";
import http from "highlight.js/lib/languages/http";
import powershell from "highlight.js/lib/languages/powershell";
import {
  Info,
  Lightbulb,
  MessageSquareWarning,
  OctagonAlert,
  TriangleAlert,
  type IconNode,
} from "lucide";
import markedFootnote from "marked-footnote";
import { icon } from "../ui";

// Not in the "common" set, but frequent in security and ops documents.
hljs.registerLanguage("http", http);
hljs.registerLanguage("powershell", powershell);

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

// Math is only tokenized here. The TeX source is emitted as escaped text and typeset by KaTeX
// after sanitizing (see math.ts), so the sanitizer never touches KaTeX output.
const blockMath: TokenizerAndRendererExtension = {
  name: "blockMath",
  level: "block",
  start: (src) => src.match(/^\$\$/m)?.index,
  tokenizer(src) {
    const match = /^\$\$([\s\S]+?)\$\$[^\S\n]*(?:\n|$)/.exec(src);
    if (match) {
      return { type: "blockMath", raw: match[0], text: match[1].trim() };
    }
  },
  renderer: (token) => `<div class="math" data-display="block">${escapeHtml(token.text)}</div>\n`,
};

const inlineMath: TokenizerAndRendererExtension = {
  name: "inlineMath",
  level: "inline",
  start: (src) => {
    const index = src.indexOf("$");
    return index < 0 ? undefined : index;
  },
  tokenizer(src) {
    // `$x$`, but not "costs $5 or $6": no space after the opening or before the closing `$`,
    // and no digit right after the closing `$`.
    const match = /^\$(?!\s)((?:\\.|[^\\$\n])+?)(?<!\s)\$(?!\d)/.exec(src);
    if (match) {
      return { type: "inlineMath", raw: match[0], text: match[1] };
    }
  },
  renderer: (token) => `<span class="math">${escapeHtml(token.text)}</span>`,
};

function createMarked(): Marked {
  return new Marked(
    { gfm: true, extensions: [blockMath, inlineMath] },
    markedFootnote(),
    {
      renderer: {
        code({ text, lang }: Tokens.Code) {
          const language = (lang ?? "").trim().split(/\s+/)[0].toLowerCase();
          if (language === "mermaid") {
            return `<div class="mermaid">${escapeHtml(text)}</div>\n`;
          }
          const body = hljs.getLanguage(language)
            ? hljs.highlight(text, { language, ignoreIllegals: true }).value
            : escapeHtml(text);
          return `<pre><code class="hljs">${body}</code></pre>\n`;
        },
        // Marks GitHub alert quotes; convertAlerts() builds the callout after sanitizing.
        // Decided on the markdown source, so an escaped "\[!NOTE]" stays a quote.
        blockquote({ tokens, raw }: Tokens.Blockquote) {
          const kind = alertKind(raw);
          return kind
            ? `<blockquote data-alert="${kind}">\n${this.parser.parse(tokens)}</blockquote>\n`
            : false;
        },
      },
    },
  );
}

// GitHub-style slug from the heading text: lowercase, punctuation removed, spaces to hyphens.
function slugify(text: string): string {
  return text
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}\s_-]/gu, "")
    .replace(/\s/g, "-");
}

// Gives headings without an id a unique slug. Runs after sanitizing, because DOMPurify drops
// ids that match document properties (for example "title" or "links").
function addHeadingIds(target: HTMLElement): void {
  const used = new Set([...target.querySelectorAll("[id]")].map((node) => node.id));
  for (const heading of target.querySelectorAll("h1, h2, h3, h4, h5, h6")) {
    if (heading.id) {
      continue;
    }
    const base = slugify(heading.textContent ?? "") || "section";
    let id = base;
    for (let count = 1; used.has(id); count++) {
      id = `${base}-${count}`;
    }
    used.add(id);
    heading.id = id;
  }
}

const ALERTS: Record<string, [title: string, icon: IconNode]> = {
  note: ["Note", Info],
  tip: ["Tip", Lightbulb],
  important: ["Important", MessageSquareWarning],
  warning: ["Warning", TriangleAlert],
  caution: ["Caution", OctagonAlert],
};

// GitHub alert type of a quote's markdown: the first line is only "[!NOTE]" (or TIP, IMPORTANT,
// WARNING, CAUTION; any case) and a body follows. Undefined for other quotes.
function alertKind(raw: string): string | undefined {
  const match = /^ {0,3}>[^\S\n]?\[!(\w+)\][^\S\n]*(?:\n|$)/.exec(raw);
  const kind = match?.[1].toLowerCase() ?? "";
  if (!match || !Object.hasOwn(ALERTS, kind)) {
    return undefined;
  }
  const body = raw.slice(match[0].length).replace(/^ {0,3}>/gm, "").trim();
  return body ? kind : undefined;
}

// Turns marked top-level alert quotes into callouts with an icon and a title. GitHub ignores
// alerts in nested quotes and lists, so those stay quotes.
function convertAlerts(target: HTMLElement): void {
  const doc = target.ownerDocument;
  for (const quote of target.querySelectorAll<HTMLElement>(":scope > blockquote[data-alert]")) {
    const kind = quote.dataset.alert ?? "";
    if (!Object.hasOwn(ALERTS, kind)) {
      continue;
    }
    // Remove the marker, and a line break or spaces after it ("[!NOTE]  " ends with <br>).
    const first = quote.firstElementChild;
    if (first?.localName === "p") {
      const marker = first.firstChild;
      if (marker && marker.nodeType === marker.TEXT_NODE) {
        marker.textContent = marker.textContent!.replace(/^\[!\w+\]\s*/, "");
      }
      while (
        first.firstChild &&
        ((first.firstChild.nodeType === first.TEXT_NODE && !first.firstChild.textContent!.trim()) ||
          first.firstChild.nodeName === "BR")
      ) {
        first.firstChild.remove();
      }
      if (!first.hasChildNodes()) {
        first.remove();
      }
    }

    const [label, node] = ALERTS[kind];
    const title = doc.createElement("p");
    title.className = "lm-alert-title";
    title.append(icon(node), label);
    const alert = doc.createElement("div");
    alert.className = `lm-alert lm-alert-${kind}`;
    alert.append(title, ...quote.childNodes);
    quote.replaceWith(alert);
  }
}

// Form controls are removed with their content. DOMPurify keeps the text of removed elements,
// which would leave a button label or a textarea value on the page.
const DROPPED_WITH_CONTENT = new Set(["form", "button", "textarea", "select"]);

// Renders markdown into target. Remote markdown is untrusted: DOMPurify removes scripts, event
// handlers, javascript: URLs, <style>, inline styles (they could hide or cover the toolbar) and
// form controls. Task-list checkboxes are the only inputs kept.
// The sanitized HTML is parsed fresh into the page. Moving DOMPurify's own nodes into the page
// is not safe in Chrome content scripts: an <img onerror> handler still fired after DOMPurify
// removed the attribute.
export function renderMarkdown(source: string, target: HTMLElement): void {
  const html = createMarked().parse(source, { async: false });
  const purify = DOMPurify(target.ownerDocument.defaultView!);
  purify.addHook("uponSanitizeElement", (node, data) => {
    if (DROPPED_WITH_CONTENT.has(data.tagName)) {
      node.textContent = "";
    }
  });
  target.innerHTML = purify.sanitize(
    html,
    {
      FORBID_TAGS: ["style", ...DROPPED_WITH_CONTENT],
      FORBID_ATTR: ["style"],
    },
  );

  for (const input of target.querySelectorAll("input")) {
    if (input.type === "checkbox") {
      input.disabled = true;
    } else {
      input.remove();
    }
  }

  addHeadingIds(target);
  convertAlerts(target);

  // Wide tables scroll inside a wrapper instead of stretching the page.
  for (const table of target.querySelectorAll("table")) {
    const wrapper = target.ownerDocument.createElement("div");
    wrapper.className = "table-scroll";
    table.replaceWith(wrapper);
    wrapper.append(table);
  }
}
