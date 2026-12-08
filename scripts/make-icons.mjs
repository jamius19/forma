/*
 * Author: Jamius Siam
 * Since: 08/12/2026
 */

// Renders assets/icon.svg to the PNG sizes the manifest uses. Run with `pnpm icons`.
import sharp from "sharp";

for (const size of [16, 32, 48, 128]) {
  await sharp("assets/icon.svg", { density: 384 })
    .resize(size, size)
    .png()
    .toFile(`public/icons/icon-${size}.png`);
}
