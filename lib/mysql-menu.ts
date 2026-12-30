import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import type { PoolConnection, ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import type { MenuItem } from './db';
import { mysqlDatabase, mysqlWrite, rows } from './booking-mysql';
import sourceMenu from './source-menu.json';

const schema = [
  `CREATE TABLE IF NOT EXISTS menu_import (id TINYINT PRIMARY KEY, imported_at DATETIME NOT NULL,
    item_count INT NOT NULL, image_count INT NOT NULL) ENGINE=InnoDB`,
  `CREATE TABLE IF NOT EXISTS images (id VARCHAR(150) PRIMARY KEY, mime VARCHAR(80) NOT NULL,
    data LONGBLOB NOT NULL, created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP)
    ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin`,
  `CREATE TABLE IF NOT EXISTS menu_items (
    id VARCHAR(150) COLLATE utf8mb4_bin PRIMARY KEY, name VARCHAR(160) NOT NULL,
    description TEXT NOT NULL, category VARCHAR(80) NOT NULL, kind ENUM('food','drink') NOT NULL,
    price DECIMAL(8,2), price_note VARCHAR(200) NOT NULL, image_id VARCHAR(150) COLLATE utf8mb4_bin,
    available BOOLEAN NOT NULL, featured BOOLEAN NOT NULL, sort_order INT NOT NULL,
    updated_at DATETIME(6) DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
    FOREIGN KEY (image_id) REFERENCES images(id), INDEX menu_order(kind,available,sort_order)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS menu_categories (kind ENUM('food','drink') NOT NULL,
    name VARCHAR(80) NOT NULL, PRIMARY KEY (kind,name))
    ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
];

const columns = 'id,name,description,category,kind,price,price_note,image_id,available,featured,sort_order';
const insertItem = 'INSERT INTO menu_items (' + columns + ') VALUES (?,?,?,?,?,?,?,?,?,?,?)';
const values = (m: MenuItem) => [m.id,m.name,m.description,m.category,m.kind,m.price,m.price_note,
  m.image_id,m.available,m.featured,m.sort_order];
const asItem = (r: RowDataPacket): MenuItem => ({
  id:r.id, name:r.name, description:r.description, category:r.category, kind:r.kind,
  price:r.price === null ? null : Number(r.price), price_note:r.price_note, image_id:r.image_id,
  available:Boolean(r.available), featured:Boolean(r.featured), sort_order:Number(r.sort_order),
});

// The marker survives restarts, so edits and intentional deletions are never reseeded.
async function initialize() {
  const db = await mysqlDatabase();
  for (const ddl of schema) await db.query(ddl);
  if ((await rows(db,'SELECT id FROM menu_import WHERE id=1')).length) return db;
  const folder = join(process.cwd(), 'public', 'photos');
  const photos = await Promise.all((await readdir(folder)).filter(f => /^[a-z0-9-]+\.webp$/.test(f) && !f.startsWith('review-'))
    .map(async file => ({ id: file.slice(0,-5), data: await readFile(join(folder,file)) })));
  if (!sourceMenu.length || sourceMenu.some(i => i.image_id && !photos.some(p => p.id === i.image_id))) {
    throw new Error('Restaurant menu assets are incomplete');
  }
  await mysqlWrite(async tx => {
    if ((await rows(tx,'SELECT id FROM menu_import WHERE id=1')).length) return;
    for (const photo of photos) {
      await tx.execute("INSERT INTO images (id,mime,data) VALUES (?,'image/webp',?) ON DUPLICATE KEY UPDATE id=id",
        [photo.id,photo.data]);
    }
    for (const item of sourceMenu) {
      await tx.execute(insertItem+' ON DUPLICATE KEY UPDATE id=id', values(item));
      await tx.execute('INSERT INTO menu_categories(kind,name) VALUES (?,?) ON DUPLICATE KEY UPDATE name=name',
        [item.kind,item.category]);
    }
    await tx.execute('INSERT INTO menu_import VALUES (1,UTC_TIMESTAMP(),?,?)',[sourceMenu.length,photos.length]);
  });
  return db;
}

let setup: ReturnType<typeof initialize> | undefined;
function menuDb() {
  return setup ??= initialize().catch(error => { setup = undefined; throw error; });
}

export async function menuItems(kind?: string) {
  const filter = kind ? ' WHERE kind=? AND available=1' : '';
  const list = await rows(await menuDb(),'SELECT '+columns+' FROM menu_items'+filter+' ORDER BY sort_order,name',kind?[kind]:[]);
  return list.map(asItem);
}

export async function menuItem(id: string) {
  const [r] = await rows(await menuDb(),'SELECT '+columns+' FROM menu_items WHERE id=?',[id]);
  return r ? asItem(r) : undefined;
}

export async function imageIds() {
  return (await rows(await menuDb(),"SELECT id FROM images WHERE id NOT LIKE 'review-%' ORDER BY id")).map(r => String(r.id));
}

export async function imageExists(id: string) {
  return Boolean((await rows(await menuDb(),'SELECT id FROM images WHERE id=?',[id])).length);
}

export async function photo(id: string) {
  return (await rows(await menuDb(),'SELECT mime,data FROM images WHERE id=?',[id]))[0];
}

export async function upload(id: string, data: Buffer) {
  await (await menuDb()).execute("INSERT INTO images(id,mime,data) VALUES (?,'image/webp',?)",[id,data]);
}

export async function saveItem(item: MenuItem) {
  await menuDb();
  await mysqlWrite(async tx => {
    await tx.execute(insertItem+` ON DUPLICATE KEY UPDATE name=VALUES(name),description=VALUES(description),
      category=VALUES(category),kind=VALUES(kind),price=VALUES(price),price_note=VALUES(price_note),
      image_id=VALUES(image_id),available=VALUES(available),featured=VALUES(featured),sort_order=VALUES(sort_order)`, values(item));
  });
}

export async function deleteItem(id: string) {
  await menuDb();
  return mysqlWrite(async tx => (await tx.execute<ResultSetHeader>('DELETE FROM menu_items WHERE id=?',[id]))[0].affectedRows > 0);
}

export async function setVisibility(id:string, available:boolean, featured:boolean) {
  await (await menuDb()).execute('UPDATE menu_items SET available=?,featured=? WHERE id=?',[available,featured,id]);
}

export async function setPhoto(id:string, imageId:string) {
  await (await menuDb()).execute('UPDATE menu_items SET image_id=? WHERE id=?',[imageId,id]);
}

export async function categories(tx?: PoolConnection) {
  return rows(tx ?? await menuDb(),`SELECT c.kind,c.name,COUNT(i.id) AS item_count
    FROM (SELECT kind,name FROM menu_categories UNION SELECT kind,category FROM menu_items) c
    LEFT JOIN menu_items i ON i.kind=c.kind AND i.category=c.name
    GROUP BY c.kind,c.name ORDER BY c.kind,c.name`);
}

export async function changeCategory(action:'add'|'rename'|'remove',
  {kind,name,newName,replacement}:{kind:string;name:string;newName?:string;replacement?:string}) {
  await menuDb();
  return mysqlWrite(async tx => {
    const list = (await categories(tx)).filter(c=>c.kind===kind);
    const find = (s:string) => list.find(c=>c.name.toLowerCase()===s.toLowerCase());
    const current = find(name);
    const error = (error:string,status:number) => Response.json({error},{status});
    const add = async (n:string) => tx.execute('INSERT INTO menu_categories(kind,name) VALUES(?,?) ON DUPLICATE KEY UPDATE name=name',[kind,n]);
    if (action==='add') {
      if (current) return error('This category already exists.',409);
      await add(name);
      return Response.json({ok:true,kind,name});
    }
    if (!current) return error('This category no longer exists.',404);
    let target: string | undefined;
    if (action==='rename' && newName) {
      const other = find(newName);
      if (other && other!==current) return error('A category with this name already exists.',409);
      target = newName;
    } else if (Number(current.item_count)>0) {
      if (!replacement) return error('Choose another category to keep the items in this category.',400);
      const other = find(replacement);
      if (!other) return error('The replacement category no longer exists.',404);
      if (other===current) return error('Choose a different replacement category.',400);
      target = other.name;
    }
    await tx.execute('DELETE FROM menu_categories WHERE kind=? AND name=?',[kind,name]);
    if (target) {
      await add(target);
      await tx.execute('UPDATE menu_items SET category=? WHERE kind=? AND category=?',[target,kind,name]);
    }
    return Response.json(action==='rename' ? {ok:true,kind,name:target} : {ok:true,movedItems:Number(current.item_count)});
  });
}
