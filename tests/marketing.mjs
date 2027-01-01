import assert from 'node:assert/strict';
import { randomBytes, randomUUID, scryptSync } from 'node:crypto';
import { createServer } from 'node:http';
import { createServer as mailServer } from 'node:net';
import mysql from 'mysql2/promise';
import next from 'next';
import { chromium } from '@playwright/test';

const url = new URL(process.env.TEST_LOCAL_MYSQL);
assert.equal(url.hostname,'127.0.0.1');
assert.match(url.pathname,/^\/local_staff_marketing\d*$/);
assert.equal(url.search,'');
const db=await mysql.createConnection(url.href);
assert.deepEqual((await db.query('SHOW TABLES'))[0],[]);
const received=[];
const smtp=mailServer(socket=>{
  let text='',message=false,targets=[];
  const reply=line=>socket.write(line+'\r\n');
  reply('220 localhost');
  socket.on('data',buf=>{
    text+=buf.toString();
    while(text.includes('\r\n')){
      if(message){
        const end=text.indexOf('\r\n.\r\n');
        if(end<0)break;
        received.push({targets,content:text.slice(0,end)});
        targets=[];message=false;text=text.slice(end+5);reply('250 queued');
        continue;
      }
      const i=text.indexOf('\r\n'),line=text.slice(0,i);
      text=text.slice(i+2);
      if(line.startsWith('EHLO'))reply('250-localhost\r\n250 AUTH PLAIN');
      else if(line.startsWith('AUTH'))reply('235 OK');
      else if(line==='DATA'){message=true;reply('354 send');}
      else if(line==='QUIT'){socket.end('221 bye\r\n');break;}
      else {if(line.startsWith('RCPT TO:'))targets.push(line);reply('250 OK');}
    }
  });
});
await new Promise(ok=>smtp.listen(0,'127.0.0.1',ok));
Object.assign(process.env,{NODE_ENV:'production',BOOKING_MYSQL_URL:url.href,IMPORT_NEON_HISTORY:'false',
  DATABASE_URL:'postgres://unused@127.0.0.1:1/no_legacy', DATABASE_URL_UNPOOLED:'',DATABASE_URL_POOLED:'',
  SMTP_HOST:'127.0.0.1',SMTP_PORT:String(smtp.address().port),SMTP_SECURE:'false',
  SMTP_USER:'staff@example.test',SMTP_PASSWORD:'test',RESERVATION_EMAIL_FROM:'staff@example.test',RESERVATION_OWNER_EMAIL:'owner@example.test'});
const app=next({dev:false,hostname:'127.0.0.1'});
const server=createServer(app.getRequestHandler());
let browser;
try {
  await app.prepare();
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const base=process.env.APP_ORIGIN='http://127.0.0.1:'+server.address().port;
  const path='/api/admin/marketing';
  let cookie='';
  const call=(route,body,origin=base)=>fetch(base+route,{method:body?'POST':'GET',headers:{origin,cookie,'content-type':'application/json'},body:JSON.stringify(body)});
  const json=async(route,body)=>{
    const response=await call(route,body);
    assert.ok(response.ok,route+' '+response.status);
    return response.json();
  };
  assert.equal((await call(path+'?export=all')).status,403);
  const availability=await json('/api/reservations/availability');
  const password=randomBytes(18).toString('hex');
  const salt=randomBytes(16).toString('hex');
  await db.execute("INSERT INTO staff_accounts VALUES ('owner','admin',?)",[salt+':'+scryptSync(password,salt,64).toString('hex')]);
  const login=await call('/api/admin/login',{username:'admin',password});
  cookie=login.headers.get('set-cookie').split(';')[0];
  assert.equal((await call(path,{action:'continue',id:randomUUID()},'https://other.example')).status,403);
  const book=(email,marketingOptIn=false)=>json('/api/reservations',{email,marketingOptIn,name:'=Sample, "Guest"',phone:'+16135550101',
    date:availability.maxDate,time:'18:00',guests:2,notes:'never export this'});
  await book('first@example.test');
  await book('FIRST@example.test');
  for(const name of ['second','third','fourth','fifth']) await book(name+'@example.test',true);
  const info=await json(path);
  assert.equal(info.customers.length,5);
  assert.equal(info.customers.find(c=>c.email==='first@example.test').bookings,2);
  assert.equal(info.customers.filter(c=>c.status==='Subscribed').length,4);
  const exportAll=await call(path+'?export=all');
  assert.match(exportAll.headers.get('content-disposition'),/attachment/);
  const csv=await exportAll.text();
  assert.equal(csv.trim().split('\r\n').length,6);
  assert.ok(csv.includes("'=Sample")&&csv.includes("'+" )&&!csv.includes('never export'));
  assert.ok(!(await (await call(path+'?export=subscribers')).text()).includes('first@example.test'));
  const change=(email,subscribe)=>json(path,{action:'consent',email,subscribe,evidence:'Signed permission on file, 2027-01-01'});
  await change('first@example.test',true);
  received.length=0;
  const send={action:'send',id:randomUUID(),confirmed:true,subject:'Special offer',body:'Test <script>\nSecond line',audience:info.audience};
  assert.equal((await call(path,send)).status,409);
  send.audience=(await json(path)).audience;
  await json(path,send);
  assert.equal((await call(path,send)).status,409);
  await change('first@example.test',false);
  assert.equal(received.length,0);
  const advance=()=>json(path,{action:'continue',id:send.id});
  await Promise.all([advance(),advance()]);
  await advance();
  assert.equal(received.length,4);
  assert.equal(new Set(received.flatMap(r=>r.targets)).size,4);
  assert.ok(received.every(r=>r.targets.length===1&&!r.targets[0].includes('first@')&&r.content.includes('List-Unsubscribe:')));
  const [contacts]=await db.query("SELECT token FROM marketing_contacts WHERE email='second@example.test'");
  const optOut='/offers/unsubscribe?token='+contacts[0].token;
  assert.equal((await call(optOut)).status,200);
  assert.equal((await json(path)).customers.filter(c=>c.status==='Subscribed').length,4);
  assert.equal((await call(optOut,{})).status,200);
  await book('second@example.test',true);
  assert.equal((await json(path)).customers.filter(c=>c.status==='Subscribed').length,3);
  const [history]=(await json(path)).campaigns;
  assert.deepEqual([history.sent,history.pending,history.skipped,history.failed],[4,0,1,0]);
  console.log('Passed owner access, CSV, booking consent, duplicate prevention, isolated SMTP, unsubscribe and opt-out suppression.');
  browser=await chromium.launch({headless:true,channel:'chrome'});
  const page=await browser.newPage();
  await page.context().addCookies([{name:cookie.split('=')[0],value:cookie.split('=')[1],url:base}]);
  await page.goto(base+'/admin');
  await page.getByRole('button',{name:'Marketing',exact:true}).click();
  await page.getByLabel('Subject line').fill('Dinner at Namche');
  await page.getByLabel('Message',{exact:true}).fill('Come in this Friday for our special.');
  for(const width of [1360,390]){
    await page.setViewportSize({width,height:900});
    await page.getByText('Export CSV',{exact:true}).waitFor();
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);
    await page.getByRole('button',{name:'Review email'}).click();
    await page.getByRole('button',{name:'Send to 3 subscribers'}).waitFor();
    await page.keyboard.press('Escape');
  }
  await page.goto(base+'/reservations');
  assert.equal(await page.locator('[name="marketingOptIn"]').isChecked(),false);
  console.log('Passed desktop and mobile campaign preview and unchecked booking opt-in.');
} finally {
  await browser?.close();
  await db.end();
  server.closeAllConnections();
  server.close();
  smtp.close();
  await app.close();
}
process.exit(0);
