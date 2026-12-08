/*
 * Author: Jamius Siam
 * Since: 08/12/2026
 */

import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { build, defineConfig, type Plugin } from "vite";

// One build per browser. Only "chrome" exists now; a Firefox build adds manifest/firefox.json
// and runs with BROWSER=firefox.
const browser = process.env.BROWSER ?? "chrome";
const outDir = resolve(import.meta.dirname, "dist", browser);
const readJson = (file: string) =>
  JSON.parse(
    readFileSync(resolve(import.meta.dirname, file), "utf8"),
  );

// Writes manifest.json = manifest/base.json + manifest/<browser>.json (shallow merge).
function manifest(): Plugin {
  return {
    name: "leafmark-manifest",
    generateBundle() {
      const merged = {
        ...readJson("manifest/base.json"),
        ...readJson(`manifest/${browser}.json`),
        version: readJson("package.json").version,
      };
      this.emitFile({
        type: "asset",
        fileName: "manifest.json",
        source: JSON.stringify(merged, null, 2),
      });
    },
  };
}

// Content scripts must be classic scripts, so the loader gets its own IIFE build.
function contentScript(): Plugin {
  return {
    name: "leafmark-content-script",
    apply: "build",
    async closeBundle() {
      await build({
        configFile: false,
        logLevel: "warn",
        publicDir: false,
        build: {
          outDir,
          emptyOutDir: false,
          lib: {
            entry: resolve(import.meta.dirname, "src/content/loader.ts"),
            formats: ["iife"],
            name: "leafmarkLoader",
            fileName: () => "content.js",
          },
        },
      });
    },
  };
}

export default defineConfig({
  root: resolve(import.meta.dirname, "src"),
  publicDir: resolve(import.meta.dirname, "public"),
  // Relative base: chunk and CSS URLs resolve from import.meta.url (the extension origin),
  // not from the web page the viewer runs in.
  base: "./",
  plugins: [manifest(), contentScript()],
  build: {
    outDir,
    emptyOutDir: true,
    target: "chrome120",
    modulePreload: false,
    // Emit every asset as a file. Strict page CSPs (e.g. raw.githubusercontent.com) block
    // data: URIs in CSS, but not chrome-extension:// URLs.
    assetsInlineLimit: 0,
    rolldownOptions: {
      input: {
        viewer: resolve(import.meta.dirname, "src/viewer/main.ts"),
        options: resolve(import.meta.dirname, "src/options/index.html"),
      },
      output: {
        entryFileNames: "assets/[name].js",
      },
    },
  },
});
