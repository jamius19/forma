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
