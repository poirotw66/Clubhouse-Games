import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { existsSync } from 'node:fs';

const root = fileURLToPath(new URL('../', import.meta.url));
const source = path.join(root, 'assets/covers');
const output = path.join(source, 'optimized');
const { categories } = JSON.parse(await fs.readFile(path.join(root, 'data/games.json'), 'utf8'));
await fs.mkdir(output, { recursive: true });
// Reel frames occupy a fraction of a card. Keep the full still for the dialog.
const details = JSON.parse(await fs.readFile(path.join(root, 'data/showcase.json'), 'utf8'));
for (const [id, game] of Object.entries(details)) {
  if (!game.clip) continue;
  const still = path.join(root, 'assets/previews', id + '.webp');
  await sharp(still).resize(384, 216).webp({ quality: 79 }).toFile(path.join(output, id + '-reel.webp'));
}
let originalBytes = 0;
let webpBytes = 0;
for (const { gameFolder } of categories.flatMap((category) => category.games)) {
  if (!gameFolder) continue;
  const poster = path.join(root, 'scripts/cover-art', gameFolder + '.webp');
  const wideArt = path.join(root, 'assets/spotlight', gameFolder.toLowerCase() + '.webp');
  const input = existsSync(poster) ? poster : existsSync(wideArt) ? wideArt : path.join(source, gameFolder + '.jpg');
  try {
    await fs.access(input);
  } catch {
    console.warn(`skip cover (missing): ${gameFolder}.jpg`);
    continue;
  }
  originalBytes += (await fs.stat(input)).size;
  // Preserve the right-hand focal point when framing panoramic spotlight illustrations.
  const frame = sharp(input).rotate();
  if (input === wideArt) {
    const { width, height } = await frame.metadata();
    const cropped = Math.round(height * 16 / 9);
    frame.extract({ left: width - cropped, top: 0, width: cropped, height });
  }
  for (const width of [320, 640]) {
    const result = await frame.clone().resize(width, width * 9 / 16, { fit: 'cover' })
      .webp({ quality: 78 }).toFile(path.join(output, `${gameFolder}-${width}.webp`));
    if (width === 640) webpBytes += result.size;
    if (result.size > 150 * 1024) throw new Error(`${gameFolder}: ${width}px cover exceeds 150 KiB`);
  }
  const fallback = await frame.clone().resize(640, 360, { fit: 'cover' })
    .jpeg({ quality: 78, mozjpeg: true }).toFile(path.join(output, `${gameFolder}-640.jpg`));
  if (fallback.size > 200 * 1024) throw new Error(`${gameFolder}: JPEG cover exceeds 200 KiB`);
}
console.log(`Covers: ${(originalBytes / 1024).toFixed(0)} KiB originals → ${(webpBytes / 1024).toFixed(0)} KiB at 640px WebP (${(100 * (1 - webpBytes / originalBytes)).toFixed(1)}% smaller).`);
