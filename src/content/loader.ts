/*
 * Author: Jamius Siam
 * Since: 08/12/2026
 */

import { assetUrl } from "../platform/ext";

// Classic content script (MV3 content scripts cannot be ES modules). It stays tiny and loads
// the viewer module only when the page is a raw markdown file shown as plain text.
const MARKDOWN_PATH = /\.(md|markdown|mdown|mkd)$/i;
const TEXT_TYPES = ["text/plain", "text/markdown", "text/x-markdown"];

if (MARKDOWN_PATH.test(location.pathname) && TEXT_TYPES.includes(document.contentType)) {
  import(assetUrl("assets/viewer.js"));
}
