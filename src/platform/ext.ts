/*
 * Author: Jamius Siam
 * Since: 08/12/2026
 */

// The only file that touches the browser extension API. Firefox exposes `browser`, Chrome
// `chrome`; both support the promise-based calls used here.
const scope = globalThis as { browser?: typeof chrome; chrome?: typeof chrome };
const api = (scope.browser ?? scope.chrome)!;

export function assetUrl(path: string): string {
  return api.runtime.getURL(path);
}

export async function getSynced<T extends object>(defaults: T): Promise<T> {
  return (await api.storage.sync.get(defaults)) as T;
}

export async function setSynced(values: object): Promise<void> {
  await api.storage.sync.set(values);
}

export async function getLocal<T extends object>(defaults: T): Promise<T> {
  return (await api.storage.local.get(defaults)) as T;
}

export async function setLocal(values: object): Promise<void> {
  await api.storage.local.set(values);
}

// Messages between the viewer, the service worker and the offscreen document (semantic search).
export async function sendMessage<T>(message: object): Promise<T> {
  return (await api.runtime.sendMessage(message)) as T;
}

// Calls handler for every message; a handler that returns a promise answers with its value.
// Returns undefined for messages it does not handle, so other listeners can answer them.
export function onMessage(
  handler: (message: { type?: string } & Record<string, unknown>) => Promise<unknown> | undefined,
): void {
  api.runtime.onMessage.addListener((message, _sender, respond) => {
    const reply = handler(message);
    if (!reply) {
      return false;
    }
    reply.then(
      (value) => respond({ value }),
      (error: unknown) => respond({ error: String(error) }),
    );
    return true;
  });
}

// Chrome only: the offscreen document that runs the embedding model. Firefox would use a
// background page instead.
export async function ensureOffscreen(path: string, justification: string): Promise<void> {
  const url = api.runtime.getURL(path);
  const existing = await api.runtime.getContexts({
    contextTypes: [api.runtime.ContextType.OFFSCREEN_DOCUMENT],
    documentUrls: [url],
  });
  if (!existing.length) {
    await api.offscreen.createDocument({
      url,
      reasons: [api.offscreen.Reason.WORKERS],
      justification,
    });
  }
}

export async function closeOffscreen(): Promise<void> {
  await api.offscreen.closeDocument().catch(() => {});
}
