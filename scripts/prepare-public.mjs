import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { reviews } from './source-reviews.mjs';
import { slug, sourceMenu } from './source-menu.mjs';

// Build only from the published restaurant assets. No database or credentials required.
const output = 'public/photos';
await fs.mkdir(output, { recursive: true });
async function photo(id, file, width = 1200) {
  await sharp(file).rotate().resize({ width, withoutEnlargement: true })
    .webp({ quality: 83 }).toFile(path.join(output, id + '.webp'));
}

const assets = {};
for (const file of await fs.readdir('Menus')) {
  if (!/\.(jpe?g|png)$/i.test(file) || file.includes('contact-sheet')) continue;
  const id = slug(path.parse(file).name);
  assets[file] = id;
  await photo(id, path.join('Menus', file), 900);
}
await photo('logo', 'Logo without BG.png', 512);
await photo('restaurant', 'Outdoor Restaurant Phots.jpg', 1600);
await photo('restaurant-outdoor-v2', 'Outdoor Image.png', 2100);
await photo('chef', 'Chef/3c895884-bb77-41ac-a44e-a5777982d1be.jpg');
await photo('welcome-food', 'Foodd.png');
await photo('catering-bitroot', 'bitroot.png');
await photo('himalayan-paper-v1', 'assets/himalayan-paper.png');
for (const file of await fs.readdir('assets/namche-bar')) {
  if (file.endsWith('.webp')) await fs.copyFile(path.join('assets/namche-bar', file), path.join(output, file));
}

for (const review of reviews) {
  await sharp(path.join('Reviews',review.file)).resize(120,120).webp({quality:90})
    .toFile(path.join(output,'review-'+review.id+'.webp'));
}
const items = await sourceMenu(assets);
for (const item of items) {
  item.available = true;
  if (item.id === 'drink-himalayan-masala-milk-tea') item.image_id = 'bar-masala-tea-v2';
  if (item.category === 'Himalayan Cocktails') item.category = 'Signature Bar Drinks';
  if (item.image_id) await fs.access(path.join(output, item.image_id + '.webp'));
}
await fs.writeFile('lib/source-menu.json', JSON.stringify(items));
