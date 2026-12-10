/*
 * Author: Jamius Siam
 * Since: 10/12/2026
 */

import type { FeatureExtractionPipeline } from "@huggingface/transformers";
import { assetUrl } from "../platform/ext";

// Semantic search model: all-MiniLM-L6-v2 (English sentence embeddings, 384 numbers per text),
// 8-bit, about 23 MB. It runs on the CPU with the ONNX runtime's WebAssembly build (about
// 27 MB). Both download from the settings page into the extension's Cache Storage:
// transformers.js keeps the model files in "transformers-cache", the runtime goes in
// RUNTIME_CACHE. The small runtime loader (.mjs) ships with the extension (vite.config.ts):
// the extension's CSP does not allow the blob: URL that transformers.js would load it from.
export const MODEL = "Xenova/all-MiniLM-L6-v2";
const MODEL_CACHE = "transformers-cache";
const RUNTIME_CACHE = "forma-runtime";
const RUNTIME_LOADER = "ort/ort-wasm-simd-threaded.asyncify.mjs";

export interface Progress {
  loaded: number;
  total: number;
}

async function transformers() {
  const module = await import("@huggingface/transformers");
  const version = module.env.backends.onnx.versions?.web;
  const runtimeUrl =
    `https://cdn.jsdelivr.net/npm/onnxruntime-web@${version}` +
    "/dist/ort-wasm-simd-threaded.asyncify.wasm";
  return { module, runtimeUrl };
}

// Points the runtime at the bundled loader and the cached .wasm. Fails if the .wasm is not
// downloaded.
async function setUp(): Promise<typeof import("@huggingface/transformers")> {
  const { module, runtimeUrl } = await transformers();
  const cached = await (await caches.open(RUNTIME_CACHE)).match(runtimeUrl);
  if (!cached) {
    throw new Error("The semantic search runtime is not downloaded.");
  }
  const { env } = module;
  env.allowLocalModels = false;
  env.useWasmCache = false;
  const wasm = env.backends.onnx.wasm!;
  wasm.wasmPaths = { mjs: assetUrl(RUNTIME_LOADER), wasm: runtimeUrl };
  wasm.wasmBinary = await cached.arrayBuffer();
  wasm.numThreads = 1;
  return module;
}

let extractor: Promise<FeatureExtractionPipeline> | undefined;

function load(onProgress?: (file: string, progress: Progress) => void) {
  extractor ??= setUp().then(({ pipeline }) =>
    pipeline("feature-extraction", MODEL, {
      dtype: "q8",
      device: "wasm",
      progress_callback: (info) => {
        if (info.status === "progress") {
          onProgress?.(info.file, { loaded: info.loaded, total: info.total });
        }
      },
    }),
  );
  // A failed load can be tried again.
  extractor.catch(() => (extractor = undefined));
  return extractor;
}

// Downloads the runtime and the model, reporting the bytes of every file, then loads the model
// once to check it works.
export async function download(onProgress: (file: string, progress: Progress) => void) {
  const { runtimeUrl } = await transformers();
  const cache = await caches.open(RUNTIME_CACHE);
  if (!(await cache.match(runtimeUrl))) {
    const response = await fetch(runtimeUrl);
    if (!response.ok || !response.body) {
      throw new Error(`Runtime download failed (${response.status})`);
    }
    const total = Number(response.headers.get("content-length")) || 0;
    const chunks: Uint8Array[] = [];
    let loaded = 0;
    const reader = response.body.getReader();
    for (let part = await reader.read(); !part.done; part = await reader.read()) {
      chunks.push(part.value);
      loaded += part.value.length;
      onProgress("runtime", { loaded, total });
    }
    await cache.put(
      runtimeUrl,
      new Response(new Blob(chunks as BlobPart[]), {
        headers: { "content-type": "application/wasm" },
      }),
    );
  }
  extractor = undefined;
  await load(onProgress);
}

export async function isDownloaded(): Promise<boolean> {
  const { runtimeUrl } = await transformers();
  const runtime = await (await caches.open(RUNTIME_CACHE)).match(runtimeUrl);
  const models = await (await caches.open(MODEL_CACHE)).keys();
  return Boolean(runtime) && models.some((request) => request.url.includes(MODEL));
}

export async function remove(): Promise<void> {
  extractor = undefined;
  await Promise.all([caches.delete(RUNTIME_CACHE), caches.delete(MODEL_CACHE)]);
}

// Unit-length vectors (so a dot product is the cosine similarity), in batches of 32.
export async function embed(texts: string[]): Promise<number[][]> {
  const run = await load();
  const vectors: number[][] = [];
  for (let start = 0; start < texts.length; start += 32) {
    const output = await run(texts.slice(start, start + 32), { pooling: "mean", normalize: true });
    vectors.push(...(output.tolist() as number[][]));
  }
  return vectors;
}
