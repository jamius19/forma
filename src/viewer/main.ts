/*
 * Author: Jamius Siam
 * Since: 08/12/2026
 */

// Viewer entry, loaded by the content script. The app is imported dynamically so Vite's
// preload helper adds its CSS (as extension URLs) to the page before the app starts.
import("./app").then((app) => app.start());
