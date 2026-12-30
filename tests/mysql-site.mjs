import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { randomBytes, scryptSync } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import mysql from 'mysql2/promise';
import next from 'next';

// Dedicated empty loopback test database only. No SMTP or live AI traffic.
const url = new URL(process.env.TEST_LOCAL_MYSQL);
assert.equal(url.hostname,'127.0.0.1');
assert.match(url.pathname,/^\/local_staff(?:_[a-z0-9]+)?$/);
assert.equal(url.search,'');
const db = await mysql.createConnection(url.href);
assert.deepEqual((await db.query('SHOW TABLES'))[0],[]);
Object.assign(process.env,{
  BOOKING_MYSQL_URL:url.href, DATABASE_URL:'postgres://unused@127.0.0.1:1/no_legacy',
  DATABASE_URL_POOLED:'', DATABASE_URL_UNPOOLED:'',IMPORT_NEON_HISTORY:'false',
  SMTP_PASSWORD:'', GROQ_API_KEY:'local', OPENROUTER_API_KEY:'local', NODE_ENV:'production'
});
const fetchLocal=globalThis.fetch;
globalThis.fetch=async (url,opts)=>{
  const target=new URL(url.url??url);
  if (target.host==='data.accentapi.com') return new Response(null,{status:503});
  if (['api.groq.com','openrouter.ai'].includes(target.host)) {
    const body=JSON.parse(opts?.body ?? await url.clone().text());
    const isOwner=target.host==='openrouter.ai';
    const message=isOwner && !body.messages.some(m=>m.role==='tool')
      ? {role:'assistant',content:null,tool_calls:[{id:'read1',type:'function',function:{name:'list_menu',arguments:'{}'}}]}
      : {role:'assistant',content:JSON.stringify(body.messages).includes('Local test momo')?'Menu verified':'No match'};
    return Response.json({model:'mock',choices:[{finish_reason:'stop',message}]});
  }
  assert.equal(target.hostname,'127.0.0.1');
  return fetchLocal(url,opts);
};
const app=next({dev:false,hostname:'127.0.0.1'});
const server=createServer(app.getRequestHandler());
try {
  await app.prepare();
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const base=process.env.APP_ORIGIN='http://127.0.0.1:'+server.address().port;
  let cookie='';
  async function request(path,body,method=body?'POST':'GET'){
    const r=await fetchLocal(base+path,{method,headers:{origin:base,cookie,'content-type':'application/json'},body:JSON.stringify(body)});
    if (r.headers.has('set-cookie')) cookie=r.headers.get('set-cookie').split(';')[0];
    const result=await r.text();
    assert.ok(r.ok,path+' '+r.status+' '+result.slice(0,150));
    return r.headers.get('content-type')?.includes('json') ? JSON.parse(result) : result;
  }
  const source=JSON.parse(await readFile('lib/source-menu.json','utf8'));
  const [food,bar]=await Promise.all([request('/menu'),request('/namche-bar')]);
  for (const page of [food,bar]) assert.doesNotMatch(page,/viewing a saved menu|SMALL INTERRUPTION/i);
  assert.match(food,/Staff login/);
  const query=async sql=>(await db.query(sql))[0];
  assert.equal((await query('SELECT * FROM menu_items')).length,source.length);
  assert.equal((await query('SELECT COUNT(*) n FROM images WHERE LENGTH(data)>0'))[0].n,
    (await query('SELECT image_count FROM menu_import'))[0].image_count);
  assert.match(await request('/'),/KIND WORDS FROM OUR TABLE/);
  assert.equal((await query('SELECT COUNT(*) n FROM reviews r JOIN images i ON i.id=r.image_id'))[0].n,5);
  assert.equal((await request('/api/reservations/availability')).historyPending,false);
  const password=randomBytes(18).toString('hex');
  const salt=randomBytes(16).toString('hex');
  await db.execute("INSERT INTO staff_accounts VALUES ('owner','admin',?)",[salt+':'+scryptSync(password,salt,64).toString('hex')]);
  await db.query(`INSERT INTO reservations(id,name,email,phone,date,time,guests,notes,status,cancellation_note,seat_ids,created_at)
    VALUES(UUID(),'Local guest','guest@example.test','5555555555','2026-12-27','18:00',2,'Email recovery','cancelled','Cancelled by guest','[]',UTC_TIMESTAMP())`);
  await request('/api/admin/login',{username:'admin',password});
  const admin=await request('/admin');
  for(const label of ['Sign out','1 total, 0 pending','Local guest','Menu','AI assistant','Notices']) assert.ok(admin.includes(label),label);
  const categories='/api/admin/menu-categories';
  assert.ok((await request(categories)).categories.length);
  await request(categories,{kind:'food',name:'Local check'});
  const item={...source[0],name:'Local test momo',id:'test-momo',category:'Local check'};
  await request('/api/admin/menu',item);
  await request(categories,{kind:'food',name:'Local check',newName:'Renamed'},'PATCH');
  assert.equal((await query("SELECT category FROM menu_items WHERE id='test-momo'"))[0].category,'Renamed');
  assert.match(await request('/menu'),/Local test momo/);
  for (const role of ['owner','public']){
    const result=await request('/api/chat/'+role,{messages:[{role:'user',content:'List menu items'}]});
    assert.equal(result.message,'Menu verified',role+' menu');
  }
  await request(categories,{kind:'food',name:'Renamed',replacement:item.kind==='food'?source[0].category:'Starters'},'DELETE');
  await request('/api/admin/menu',{id:item.id},'DELETE');
  const path='/api/admin/notices';
  const sample={title:'Local notice',message:'Private test',type:'announcement',enabled:true};
  const {notice}=await request(path,sample);
  assert.equal((await request('/api/notices')).notices[0].id,notice.id);
  await request(path,{...sample,id:notice.id,enabled:false},'PATCH');
  assert.equal((await request('/api/notices')).notices.length,0);
  await request(path,{id:notice.id},'DELETE');
  assert.equal((await request(path)).notices.length,0);
  await request('/api/admin/logout',{});
  assert.match(await request('/admin'),/WELCOME BACK/);
  console.log('MySQL-only login, history, menu, categories, images, notices, both mocked AI menu reads and logout passed.');
} finally {
  server.close();
  await db.end();
  await app.close();
}
// Next's bundled server keeps its own MySQL pool open after app.close().
process.exit(0);
