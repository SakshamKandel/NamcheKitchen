import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { mysqlDatabase, mysqlWrite, rows } from './booking-mysql';
import { reviews } from '../scripts/source-reviews.mjs';

// Reviews render only after the homepage menu and its image table are available.
async function initialize() {
  const db = await mysqlDatabase();
  await db.query(`CREATE TABLE IF NOT EXISTS reviews (
    id VARCHAR(150) PRIMARY KEY, name VARCHAR(200) NOT NULL, excerpt TEXT NOT NULL,
    body TEXT NOT NULL, rating TINYINT NOT NULL, image_id VARCHAR(150) NOT NULL, sort_order INT NOT NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
  const existing = new Set((await rows(db,'SELECT id FROM reviews')).map(r => r.id));
  const missing = reviews.filter(r => !existing.has(r.id));
  if (missing.length) {
    const photos = await Promise.all(missing.map(r =>
      readFile(join(process.cwd(),'public','photos','review-'+r.id+'.webp'))));
    await mysqlWrite(async tx => {
      for (const [i,r] of missing.entries()) {
        const image = 'review-'+r.id;
        await tx.execute("INSERT INTO images(id,mime,data) VALUES (?,'image/webp',?) ON DUPLICATE KEY UPDATE id=id",
          [image,photos[i]]);
        await tx.execute(`INSERT INTO reviews(id,name,excerpt,body,rating,image_id,sort_order)
          VALUES (?,?,?,?,5,?,?) ON DUPLICATE KEY UPDATE id=id`,
          [r.id,r.name,r.excerpt,r.body,image,reviews.indexOf(r)]);
      }
    });
  }
  return db;
}

let setup: ReturnType<typeof initialize> | undefined;
export async function savedReviews() {
  const db = await (setup ??= initialize().catch(error => { setup = undefined; throw error; }));
  const list = await rows(db,"SELECT id,name,COALESCE(NULLIF(body,''),excerpt) AS body,rating FROM reviews ORDER BY sort_order");
  return list.map(r => ({id:String(r.id),name:String(r.name),text:String(r.body),rating:Number(r.rating)}));
}
