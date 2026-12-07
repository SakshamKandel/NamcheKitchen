import fs from 'node:fs/promises';
import path from 'node:path';
import postgres from 'postgres';

const dir = path.resolve('assets/namche-bar');
const images = [
  'bar-collage-namche-drinks-v2',
  'bar-collage-row-drinks-v2',
  'bar-collage-emerald-trio-v2',
  'bar-collage-pour-trio-v2',
  'bar-masala-tea-v2',
];

const sql = postgres(process.env.DATABASE_URL, { ssl: 'require', max: 1 });
try {
  const loaded = await Promise.all(
    images.map(async id => ({
      id,
      bytes: await fs.readFile(path.join(dir, `${id}.webp`)),
    })),
  );
  const masalaTeaBytes = loaded.find(item => item.id === 'bar-masala-tea-v2')?.bytes;

  await sql.begin(async tx => {
    for (const { id, bytes } of loaded) {
      await tx`
        insert into namche.images(id, mime, data)
        values(${id}, 'image/webp', ${bytes})
        on conflict(id) do update set mime = excluded.mime, data = excluded.data
      `;
    }
    if (masalaTeaBytes) {
      await tx`
        insert into namche.images(id, mime, data)
        values('bar-masala-tea', 'image/webp', ${masalaTeaBytes})
        on conflict(id) do update set mime = excluded.mime, data = excluded.data
      `;
    }
    await tx`
      update namche.menu_items
      set image_id = 'bar-masala-tea-v2'
      where id = 'drink-himalayan-masala-milk-tea'
    `;
  });
  console.log('Synced 5 Namche Bar images to Neon and updated Himalayan Masala Milk Tea.');
} finally {
  await sql.end();
}
