import { reviews } from './source-reviews.mjs';
import fs from 'node:fs/promises';
import postgres from 'postgres';
import sharp from 'sharp';
const sql=postgres(process.env.DATABASE_URL,{ssl:'require',max:2});
try{await sql`create table if not exists namche.reviews(id text primary key,name text not null,excerpt text not null,body text not null,rating integer not null check(rating between 1 and 5),image_id text references namche.images(id),sort_order integer not null)`;
 for(const [index,r] of reviews.entries()){const imageId='review-'+r.id;const data=await sharp(await fs.readFile('Reviews/'+r.file)).resize(120,120).webp({quality:90}).toBuffer();await sql`insert into namche.images(id,mime,data) values(${imageId},'image/webp',${data}) on conflict(id) do nothing`;await sql`insert into namche.reviews(id,name,excerpt,body,rating,image_id,sort_order) values(${r.id},${r.name},${r.excerpt},${r.body},5,${imageId},${index}) on conflict(id) do nothing`;}
 console.log('Five supplied Google reviews and reviewer photos saved in Neon.');
}finally{await sql.end();}
