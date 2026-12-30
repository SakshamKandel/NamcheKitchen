import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import postgres from 'postgres';
import sharp from 'sharp';
import { slug, sourceMenu } from './source-menu.mjs';
const sql=postgres(process.env.DATABASE_URL,{ssl:'require',max:2});
try {
 await sql.unsafe(await fs.readFile('scripts/schema.sql','utf8'));
 const assets={};
 for(const folder of ['Menus','Chef']) for(const file of await fs.readdir(folder)) {
  if(!/\.(jpe?g|png)$/i.test(file)||file.includes('contact-sheet')) continue;
  const id=folder==='Chef'?'chef':slug(file.replace(/\.[^.]+$/,''));
  const bytes=await sharp(path.join(folder,file)).rotate().resize({width:1400,withoutEnlargement:true}).webp({quality:85}).toBuffer();
  await sql`insert into namche.images(id,mime,data) values(${id},'image/webp',${bytes}) on conflict(id) do nothing`;
  assets[file]=id;
 }
 for(const [file,id] of [['Logo without BG.png','logo'],['Outdoor Restaurant Phots.jpg','restaurant']]) {
  const bytes=await sharp(file).rotate().resize({width:1600,withoutEnlargement:true}).webp({quality:88}).toBuffer();
  await sql`insert into namche.images(id,mime,data) values(${id},'image/webp',${bytes}) on conflict(id) do nothing`;
 }
 const items=await sourceMenu(assets);
 for(const item of items)await sql`insert into namche.menu_items ${sql(item)} on conflict(id) do nothing`;
 const existing=await sql`select id from namche.admins where username='admin'`;
 if(!existing.length){
  const password=crypto.randomBytes(18).toString('base64url');const salt=crypto.randomBytes(16).toString('hex');
  const hash=salt+':'+crypto.scryptSync(password,salt,64).toString('hex');
  await sql`insert into namche.admins(id,username,password_hash) values('owner','admin',${hash})`;
  await fs.mkdir('.credentials',{recursive:true});await fs.writeFile('.credentials/admin.txt',`Namche Kitchen administration\nLogin: /admin\nUsername: admin\nPassword: ${password}\n\nChange this password from the admin dashboard. Keep this file private.\n`);
 }
 console.log(`Seed complete: ${items.filter(x=>x.kind==='food').length} food items, ${items.filter(x=>x.kind==='drink').length} beverages. Images stored in Neon. Admin credentials saved privately.`);
} finally {await sql.end();}
