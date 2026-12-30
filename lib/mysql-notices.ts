import { randomUUID } from 'node:crypto';
import type { ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { mysqlDatabase, mysqlWrite, rows } from './booking-mysql';
import type { NoticeInput, SiteNotice } from './notice-input';

const fields = 'id,title,message,type,enabled,starts_on,ends_on,event_date,created_at,updated_at';

async function init() {
  const db = await mysqlDatabase();
  await db.query(`CREATE TABLE IF NOT EXISTS site_notices (
    id CHAR(36) PRIMARY KEY, title VARCHAR(120) NOT NULL, message TEXT NOT NULL,
    type ENUM('announcement','closure','event') NOT NULL, enabled BOOLEAN NOT NULL,
    starts_on DATE, ends_on DATE, event_date DATE, created_by VARCHAR(64),
    created_at DATETIME(6) NOT NULL, updated_at DATETIME(6) NOT NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
  return db;
}
let setup: ReturnType<typeof init> | undefined;
function noticesDb() {
  return setup ??= init().catch(error => { setup = undefined; throw error; });
}

const iso = (s:string) => new Date(s.replace(' ','T')+'Z').toISOString();
function format(r:RowDataPacket): SiteNotice {
  return {id:r.id,title:r.title,message:r.message,type:r.type,enabled:Boolean(r.enabled),
    starts_on:r.starts_on,ends_on:r.ends_on,event_date:r.event_date,
    created_at:iso(r.created_at),updated_at:iso(r.updated_at)};
}

export async function list(today:string, onlyVisible:boolean) {
  const filter = onlyVisible ? ' WHERE enabled=1 AND (starts_on IS NULL OR starts_on<=?) AND (ends_on IS NULL OR ends_on>=?)' : '';
  const result = await rows(await noticesDb(),'SELECT '+fields+' FROM site_notices'+filter+' ORDER BY updated_at DESC,id',
    onlyVisible?[today,today]:[]);
  return {notices:result.map(format),today};
}

export async function save(input:NoticeInput,admin:string,id?:string) {
  const key = id ?? randomUUID();
  const args = [input.title,input.message,input.type,input.enabled,input.starts_on,input.ends_on,input.event_date];
  await noticesDb();
  return mysqlWrite(async tx => {
    if (id) {
      await tx.execute(`UPDATE site_notices SET title=?,message=?,type=?,enabled=?,starts_on=?,ends_on=?,
        event_date=?,updated_at=UTC_TIMESTAMP(6) WHERE id=?`,[...args,key]);
    } else {
      await tx.execute('INSERT INTO site_notices ('+fields+',created_by) VALUES (?,?,?,?,?,?,?,?,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6),?)',
        [key,...args,admin]);
    }
    const [r] = await rows(tx,'SELECT '+fields+' FROM site_notices WHERE id=?',[key]);
    return r ? format(r) : null;
  });
}

export async function remove(id:string) {
  const [r] = await (await noticesDb()).execute<ResultSetHeader>('DELETE FROM site_notices WHERE id=?',[id]);
  return r.affectedRows>0;
}
