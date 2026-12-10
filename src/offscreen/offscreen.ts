/*
 * Author: Jamius Siam
 * Since: 10/12/2026
 */

import { embed } from "../embed/model";
import { onMessage, sendMessage } from "../platform/ext";

// Runs the embedding model for the viewer (through the service worker). The model takes about
// 100 MB of memory, so after 5 idle minutes this asks the service worker to close it.
const IDLE = 5 * 60 * 1000;
let idleTimer = 0;

onMessage((message) => {
  if (message.type !== "embed-run") {
    return undefined;
  }
  clearTimeout(idleTimer);
  return embed(message.texts as string[]).finally(() => {
    idleTimer = window.setTimeout(() => void sendMessage({ type: "embed-idle" }), IDLE);
  });
});
