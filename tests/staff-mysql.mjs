import assert from 'node:assert/strict';
import { randomBytes, scryptSync } from 'node:crypto';
import mysql from 'mysql2/promise';

// Run with a disposable local MySQL database and the production server using that same URL.
const url = new URL(process.env.TEST_LOCAL_MYSQL);
const base = new URL(process.env.TEST_BASE_URL);
assert.equal(url.hostname, '127.0.0.1');
assert.equal(base.hostname, '127.0.0.1');
assert.equal(url.pathname, '/local_staff');
assert.equal(url.search, '');
const db = await mysql.createConnection(url.href);
const post = (path, body, cookie = '', origin = base.origin) => fetch(base.origin + '/api/admin/' + path, {
  method: 'POST', redirect: 'error', headers: { origin, cookie, 'content-type': 'application/json' },
  body: JSON.stringify(body),
});
const password = randomBytes(18).toString('hex');
const next = randomBytes(18).toString('hex');
const salt = randomBytes(16).toString('hex');
const hash = salt + ':' + scryptSync(password, salt, 64).toString('hex');
const login = password => post('login', { username: 'admin', password });
async function signIn(password) {
  const result = await login(password);
  assert.equal(result.status, 200);
  const cookie = result.headers.get('set-cookie');
  assert.match(cookie, /HttpOnly/i);
  assert.match(cookie, /Secure/i);
  assert.match(cookie, /SameSite=Strict/i);
  return cookie.split(';')[0];
}
async function dashboard(cookie) {
  const r = await fetch(base.origin + '/admin', { headers: { cookie } });
  assert.equal(r.status, 200);
  return (await r.text()).includes('Sign out');
}
let inserted = false;
try {
  assert.equal((await post('login', {}, '', 'https://other.example')).status, 403);
  assert.equal((await login('incorrect')).status, 401);
  await db.execute("INSERT INTO staff_accounts (id,username,password_hash) VALUES ('owner','admin',?)", [hash]);
  inserted = true;
  const a = await signIn(password);
  const b = await signIn(password);
  assert.equal(await dashboard(a), true);
  assert.equal((await post('password', { current:'incorrect',password:next }, a)).status, 400);
  assert.equal((await post('password', { current:password,password:next }, a)).status, 200);
  assert.equal(await dashboard(a), false);
  assert.equal(await dashboard(b), false);
  assert.equal((await login(password)).status, 401);
  const c = await signIn(next);
  assert.equal((await post('logout', {}, c)).status, 200);
  assert.equal(await dashboard(c), false);
  console.log('Passed MySQL staff login, origin, cookie, dashboard, password rotation, revocation and logout checks.');
} finally {
  if (inserted) await db.execute("DELETE FROM staff_accounts WHERE id='owner'");
  await db.end();
}
