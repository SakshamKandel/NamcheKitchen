import { createHash } from 'node:crypto';

// This module has no dependency on the reservation handlers, SMTP or notifications.
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const guard = (ok, reason) => { if (!ok) throw new Error(reason); };
const tables = ['reservations','reservation_closures','images','menu_categories','menu_items','reviews','site_notices'];
const counts = dataset => Object.fromEntries(Object.entries(dataset).map(([key,list])=>[key,list.length]));
const menuFields = ['name','description','category','kind','price','price_note','image_id','available','featured','sort_order'];
const normalize = (field,x) => x == null ? null :
  field==='price' ? Number(x) : ['available','featured','enabled'].includes(field) ? Boolean(x) :
  ['seat_ids','value','payload'].includes(field) && typeof x==='string' ? JSON.parse(x) : x;
const mysqlValue = (k,v) => ['seat_ids','value','payload'].includes(k) ? JSON.stringify(v) : v;
const eq = (k,a,b) => JSON.stringify(normalize(k,a))===JSON.stringify(normalize(k,b));
const key = (table,r) => table==='menu_categories' ? r.kind+'|'+r.name :
  table==='reservation_closures' ? r.date : table==='site_content' ? r.key : table==='review_feed_cache' ? r.source : r.id;

export async function snapshot(sql, includePhotos=true) {
  return sql.begin('isolation level repeatable read read only', async pg => {
    const select = text => pg.unsafe(text);
    const stamp = field => "to_char("+field+" at time zone 'UTC','YYYY-MM-DD HH24:MI:SS.US') as "+field;
    return {
      reservations:await select(`SELECT id,name,email,phone,date::text,time::text,guests,notes,status,
        cancellation_note,table_id,seat_ids,${stamp('created_at')} FROM namche.reservations ORDER BY created_at`),
      reservation_closures:await select(`SELECT date::text,reason,public_reason,created_by,${stamp('created_at')},
        ${stamp('updated_at')} FROM namche.reservation_closures`),
      images:await select("SELECT id,mime,"+(includePhotos?'data':'NULL AS data')+",to_char(created_at at time zone 'UTC','YYYY-MM-DD HH24:MI:SS') as created_at FROM namche.images"),
      menu_items:await select(`SELECT id,${menuFields.join(',')},${stamp('updated_at')} FROM namche.menu_items`),
      menu_categories:await select('SELECT kind,name FROM namche.menu_categories'),
      reviews:await select('SELECT id,name,excerpt,body,rating,image_id,sort_order FROM namche.reviews'),
      site_notices:await select(`SELECT id,title,message,type,starts_on::text,ends_on::text,event_date::text,
        enabled,created_by,${stamp('created_at')},${stamp('updated_at')} FROM namche.site_notices`),
      site_content:await select(`SELECT key,value,${stamp('updated_at')} FROM namche.site_content`),
      review_feed_cache:await select(`SELECT source,payload,${stamp('fetched_at')} FROM namche.review_feed_cache`),
    };
  });
}

async function prepare(db) {
  // DDL is kept outside the data transaction because MySQL commits it implicitly.
  for (const table of tables) await db.query('CREATE TABLE IF NOT EXISTS pre_neon_'+table+' LIKE '+table);
  const [[photo]]=await db.query("SHOW COLUMNS FROM reviews LIKE 'image_id'");
  if (photo.Null==='NO') await db.query('ALTER TABLE reviews MODIFY image_id VARCHAR(150) NULL');
  await db.query('CREATE TABLE IF NOT EXISTS site_content (`key` VARCHAR(190) PRIMARY KEY, value JSON NOT NULL, updated_at DATETIME(6) NOT NULL) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4');
  await db.query('CREATE TABLE IF NOT EXISTS review_feed_cache (source VARCHAR(190) PRIMARY KEY, payload JSON NOT NULL, fetched_at DATETIME(6) NOT NULL) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4');
  await db.query('CREATE TABLE IF NOT EXISTS neon_transfer (id TINYINT PRIMARY KEY, report JSON NOT NULL, completed_at DATETIME(6) NOT NULL) ENGINE=InnoDB');
  await db.query('CREATE TABLE IF NOT EXISTS neon_reservation_snapshot LIKE reservations');
}

async function put(tx,table,row,replace=false) {
  const fields=Object.keys(row);
  const cols=fields.map(f=>'`'+f+'`');
  const updates=cols.slice(1).map(c=>c+'=VALUES('+c+')').join(',');
  const query='INSERT INTO '+table+' ('+cols.join(',')+') VALUES ('+fields.map(()=>'?').join(',')+')';
  await tx.execute(query+(replace?' ON DUPLICATE KEY UPDATE '+updates:''),fields.map(k=>mysqlValue(k,row[k])));
}

const read = async (tx,table,lock=false) => {
  const fields=table==='images'?'id,mime,created_at,SHA2(data,256) AS checksum':'*';
  const [list]=await tx.query('SELECT '+fields+' FROM '+table+(lock?' FOR UPDATE':''));
  return new Map(list.map(r=>[key(table,r),r]));
};

function verify(table,actual,expected) {
  for (const [k,row] of expected) {
    const found=actual.get(k);
    guard(found,'missing_'+table);
    for (const [field,value] of Object.entries(row)) {
      if (field==='data') guard(found.checksum===sha(value),'image_checksum');
      else if (field==='time') guard(found.time.padEnd(8,'0').split('.')[0]===value.split('.')[0] &&
        (found.time.split('.')[1]||'').padEnd(6,'0')===(value.split('.')[1]||'').padEnd(6,'0'),'time_precision');
      else guard(eq(field,found[field],value),'mismatch_'+table+'_'+field);
    }
  }
}

export async function migrate(db,source,baseline,commit=false) {
  if (commit) await prepare(db);
  const tx=await db.getConnection();
  try {
    await tx.beginTransaction();
    const [[marker]]=await tx.query('SELECT imported_at FROM booking_import WHERE id=1 FOR UPDATE');
    guard(marker,'missing_state');
    if (commit) {
      const [[done]]=await tx.query('SELECT report FROM neon_transfer WHERE id=1');
      if (done) { await tx.rollback(); return {alreadyImported:true,report:done.report}; }
    }
    const live={};
    for (const t of tables) live[t]=await read(tx,t,commit);
    const before=Object.fromEntries(tables.map(t=>[t,live[t].size]));
    const report={source:counts(source),before,reconciled:0,newBookings:0,keptLocalFields:0,keptLocalStatuses:0};
    if (commit) {
      for (const t of tables) {
        const [copied]=await tx.query('INSERT INTO pre_neon_'+t+' SELECT * FROM '+t);
        guard(copied.affectedRows===before[t],'backup_'+t);
      }
    }
    const apply=async (table,row,replace=false)=>{
      if(commit) await put(tx,table,row,replace);
      live[table].set(key(table,row),row);
    };
    const originals=new Map();
    for (const r of source.reservations) {
      originals.set(r.id,r);
      if(commit) await put(tx,'neon_reservation_snapshot',r);
      if (live.reservations.has(r.id)) {
        const current=live.reservations.get(r.id);
        guard(current.date===r.date && current.email.toLowerCase()===r.email.toLowerCase(),'duplicate_id');
        continue;
      }
      const recovered=[...live.reservations.values()].filter(b=>b.id.slice(0,8)===r.id.slice(0,8) &&
        b.notes.startsWith('Recovered from email.'));
      if (recovered.length) {
        const [b]=recovered;
        guard(recovered.length===1 && b.date===r.date && b.time.slice(0,8)===r.time.slice(0,8) &&
          b.guests===r.guests && b.email.trim().toLowerCase()===r.email.trim().toLowerCase(),'ambiguous_recovery');
        if(commit) await tx.execute('UPDATE reservations SET id=? WHERE id=?',[r.id,b.id]);
        live.reservations.delete(b.id);
        await apply('reservations',{...r,status:b.status,cancellation_note:b.cancellation_note,
          notes:[r.notes,b.notes].filter(Boolean).join('\n')},true);
        report.reconciled++;
        if (b.status!==r.status) report.keptLocalStatuses++;
      } else {
        await apply('reservations',r);
        report.newBookings++;
      }
    }
    for (const t of ['site_content','review_feed_cache']) live[t]=commit?await read(tx,t,true):new Map();
    for (const t of ['reservation_closures','site_notices','site_content','review_feed_cache','menu_categories']) {
      for (const row of source[t]) if (!live[t].has(key(t,row))) await apply(t,row);
    }
    for (const row of source.images) await apply('images',row,true);
    for (const row of source.reviews) await apply('reviews',row,true);
    for (const item of source.menu_items) {
      const current=live.menu_items.get(item.id);
      const seed=baseline.find(b=>b.id===item.id);
      const merged={...item};
      if(current) {
        for(const field of menuFields) {
          if(!seed || !eq(field,current[field],seed[field])) {
            merged[field]=current[field];
            merged.updated_at=current.updated_at;
            report.keptLocalFields++;
          }
        }
      }
      await apply('menu_items',merged,true);
    }
    report.after=Object.fromEntries(Object.entries(live).map(([t,map])=>[t,map.size]));
    report.statuses={};
    for(const b of live.reservations.values()) report.statuses[b.status]=(report.statuses[b.status]||0)+1;
    if (!commit) {await tx.rollback();return report;}
    for(const [t,expected] of Object.entries(live)) {
      const stored=await read(tx,t);
      guard(stored.size===expected.size,'count_'+t);
      verify(t,stored,expected);
    }
    verify('reservations',await read(tx,'neon_reservation_snapshot'),originals);
    await tx.execute('UPDATE booking_import SET imported_at=UTC_TIMESTAMP(6),reservation_count=?,closure_count=? WHERE id=1',
      [source.reservations.length,source.reservation_closures.length]);
    await tx.execute('INSERT INTO neon_transfer VALUES (1,?,UTC_TIMESTAMP(6))',[JSON.stringify(report)]);
    await tx.commit();
    return report;
  } catch(e) {
    await tx.rollback();
    throw e;
  } finally { tx.release(); }
}
