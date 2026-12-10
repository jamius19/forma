/*
 * Author: Jamius Siam
 * Since: 10/12/2026
 */

import { closeOffscreen, ensureOffscreen, onMessage, sendMessage } from "../platform/ext";

// Service worker: opens the offscreen document that runs the embedding model, passes the
// viewer's "embed" requests to it, and closes it when it reports it is idle.
onMessage((message) => {
  if (message.type === "embed") {
    return (async () => {
      await ensureOffscreen("offscreen/index.html", "Runs the local semantic search model.");
      const reply = await sendMessage<{ value?: number[][]; error?: string }>({
        type: "embed-run",
        texts: message.texts,
      });
      if (reply?.error) {
        throw new Error(reply.error);
      }
      return reply?.value;
    })();
  }
  if (message.type === "embed-idle") {
    return closeOffscreen();
  }
  return undefined;
});
