/*
 * Author: Jamius Siam
 * Since: 08/12/2026
 */

import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { build, defaultClientConditions, defineConfig, type Plugin } from "vite";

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
    name: "forma-manifest",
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

// Copies the ONNX runtime's small WebAssembly loader into dist/ort/. Semantic search loads it
// from there (src/embed/model.ts); the large .wasm is downloaded from the settings page.
function onnxLoader(): Plugin {
  return {
    name: "forma-onnx-loader",
    generateBundle() {
      const require = createRequire(import.meta.url);
      const transformers = dirname(require.resolve("@huggingface/transformers"));
      const ort = dirname(require.resolve("onnxruntime-web", { paths: [transformers] }));
      const file = "ort-wasm-simd-threaded.asyncify.mjs";
      this.emitFile({
        type: "asset",
        fileName: `ort/${file}`,
        source: readFileSync(resolve(ort, file)),
      });
    },
  };
}

// Content scripts must be classic scripts, so the loader gets its own IIFE build.
function contentScript(): Plugin {
  return {
    name: "forma-content-script",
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
            name: "formaLoader",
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
  plugins: [manifest(), onnxLoader(), contentScript()],
  // The ONNX runtime build that does not reference its .wasm, so the 27 MB file stays out of
  // the extension (the settings page downloads it).
  resolve: {
    conditions: ["onnxruntime-web-use-extern-wasm", ...defaultClientConditions],
  },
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
        offscreen: resolve(import.meta.dirname, "src/offscreen/index.html"),
        background: resolve(import.meta.dirname, "src/background/background.ts"),
      },
      output: {
        entryFileNames: "assets/[name].js",
      },
    },
  },
});
