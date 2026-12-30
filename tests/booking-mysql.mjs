import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { registerHooks } from 'node:module';
import { readFile } from 'node:fs/promises';
import postgres from 'postgres';
import mysql from 'mysql2/promise';

// Use only disposable loopback databases, never the developer's .env.local.
const source = new URL(process.env.TEST_LOCAL_PG);
const target = new URL(process.env.TEST_LOCAL_MYSQL);
for (const url of [source, target]) {
  assert.equal(url.hostname, '127.0.0.1');
  assert.equal(url.search, '');
}
const dbName = 'test_booking_' + randomUUID().replaceAll('-', '');
const pgAdmin = postgres(source.href);
const mysqlAdmin = await mysql.createConnection(target.href);
await pgAdmin.unsafe('CREATE DATABASE ' + dbName);
await mysqlAdmin.query('CREATE DATABASE ' + dbName);
target.pathname = source.pathname = '/' + dbName;
process.env.BOOKING_MYSQL_URL = target.href;
process.env.IMPORT_NEON_HISTORY = 'true';
const pg = postgres(source.href);
let blocked = true;
globalThis.testBookingSource = {
  begin(...args) {
    if (blocked) throw Object.assign(new Error('test quota'), { code: '53000' });
    return pg.begin(...args);
  },
};
const hook = registerHooks({
  resolve(specifier, context, next) {
    if (specifier === './db') return { shortCircuit: true, url: 'data:text/javascript,export const sql=globalThis.testBookingSource' };
    if (specifier.startsWith('.') && context.parentURL?.endsWith('.ts') && !specifier.endsWith('.ts')) return next(specifier + '.ts', context);
    return next(specifier, context);
  },
});
let db;
const originalNow = Date.now;
try {
  await pg.unsafe(await readFile('scripts/schema.sql', 'utf8'));
  const first = randomUUID();
  await pg`INSERT INTO namche.reservations
    (id,name,email,phone,date,time,guests,notes,status,cancellation_note,seat_ids,created_at)
    VALUES (${first},'Guest ऐ','guest@example.com','5550100','2020-01-01','10:15',2,'One','cancelled','Weather',
       ARRAY['T1-1'],'2019-12-31 22:30:00.123456-05')`;
  await pg`INSERT INTO namche.reservation_closures (date,reason,public_reason)
    VALUES ('2030-01-02','internal','Closed')`;
  const store = await import('../lib/booking-mysql.ts');
  const service = await import('../lib/reservations.ts');
  const adapter = await import('../lib/mysql-reservations.ts');
  db = await store.bookingDatabase();
  assert.equal(store.historyPending(), true);
  const input = { date:'2030-01-01',time:'18:30',guests:2,name:'Test',phone:'5550199',email:'New@example.com',notes:'test',seat_ids:[] };
  const fresh = await service.createReservation(input);
  assert.ok(fresh);
  assert.equal((await adapter.mysqlReservations())[0].status, 'pending');
  assert.deepEqual(await Promise.all(Array.from({length:4},()=>adapter.mysqlBookingLimit('test',3,60))).then(results=>results.sort()),[false,true,true,true]);
  blocked = false;
  Date.now = () => originalNow() + 65_000;
  await Promise.all([store.bookingDatabase(), store.bookingDatabase()]);
  assert.equal(store.historyPending(), false);
  assert.equal((await adapter.mysqlReservations()).length,2);
  const [old] = await store.rows(db,'SELECT * FROM reservations WHERE id=?',[first]);
  assert.equal(old.name,'Guest ऐ');
  assert.equal(old.cancellation_note,'Weather');
  assert.equal(old.created_at,'2020-01-01 03:30:00.123456');
  assert.equal(old.status,'cancelled');
  assert.deepEqual(typeof old.seat_ids === "string" ? JSON.parse(old.seat_ids) : old.seat_ids,['T1-1']);
  assert.equal((await adapter.mysqlReservations(1))[0].id,fresh);
  assert.equal((await service.createReservationResult({...input,date:'2030-01-02'})).closedReason,'Closed');
  assert.equal(await service.closeReservationDate(input.date,'private','owner','event'),1);
  assert.equal(await service.updateReservationClosure(input.date,'notes','private event'),1);
  assert.equal((await service.getReservationClosure(input.date)).reason,'private event');
  await service.reopenReservationDate(input.date);
  assert.equal(await service.getReservationClosure(input.date),null);
  assert.equal((await adapter.mysqlStatus(fresh,'confirmed',''))[0].status,'confirmed');
  const attempts = await Promise.all([1,2].map(()=>service.createReservationResult({...input,seat_ids:['T1-1']})));
  assert.equal(attempts.filter(r=>r.tableTaken).length,1);
  assert.equal((await service.assignReservationTable(fresh,['T1-1'])).status,409);
  assert.deepEqual(await service.getBookedSeatsForSlot(input.date,input.time),['T1-1']);
  assert.equal((await pg`SELECT count(*)::int AS count FROM namche.reservations`)[0].count,1);
  console.log('Booking outage, full history import, UTC, closures, rate limit, staff and seat concurrency checks passed.');
} finally {
  hook.deregister();
  Date.now = originalNow;
  await db?.end();
  await pg.end();
  await pgAdmin.unsafe('DROP DATABASE ' + dbName);
  await mysqlAdmin.query('DROP DATABASE ' + dbName);
  await pgAdmin.end();
  await mysqlAdmin.end();
}
