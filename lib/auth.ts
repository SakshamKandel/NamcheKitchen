import { mysqlDatabase, mysqlWrite, rows, useMySQL } from './booking-mysql';
import { mysqlBookingLimit } from './mysql-reservations';
import { cookies } from 'next/headers';
import { createHash, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { sql } from './db';

export const digest = (value: string) => createHash('sha256').update(value).digest('hex');
export function hashPassword(password: string) {
  const salt = randomBytes(16).toString('hex');
  return salt + ':' + scryptSync(password, salt, 64).toString('hex');
}

export function verifyPassword(password: string, stored: string) {
  try {
    const [salt, hash] = stored.split(':');
    const expected = Buffer.from(hash, 'hex');
    return expected.length === 64 && timingSafeEqual(expected, scryptSync(password, salt, 64));
  } catch {
    return false;
  }
}

const cookie = 'namche_session';
const lifetime = 8 * 60 * 60;
type Staff = { id: string; username: string };

// The seeded owner keeps the same ID for notices and other Neon foreign keys.
// Never accept the old owner password or an old Neon owner session after cutover.
export async function signIn(username: string, password: string) {
  const local = useMySQL && username === 'admin';
  const [account] = local
    ? await rows(await mysqlDatabase(), "SELECT id,password_hash FROM staff_accounts WHERE username=? AND id='owner'", [username])
    : await sql`SELECT id,password_hash FROM namche.admins WHERE username=${username}`;
  if (!account || (useMySQL && !local && account.id === 'owner') || !verifyPassword(password, account.password_hash)) return false;

  const token = (local ? 'm.' : '') + randomBytes(32).toString('hex');
  if (local) {
    await mysqlWrite(async tx => {
      await tx.query('DELETE FROM staff_sessions WHERE expires_at<=UTC_TIMESTAMP()');
      const [current] = await rows(tx, 'SELECT password_hash FROM staff_accounts WHERE id=?', [account.id]);
      if (current?.password_hash !== account.password_hash) throw new Error('Credentials changed');
      await tx.execute('INSERT INTO staff_sessions(token_hash,admin_id,expires_at) VALUES (?,?,TIMESTAMPADD(SECOND,?,UTC_TIMESTAMP()))',
        [digest(token), account.id, lifetime]);
    });
  } else {
    await sql`DELETE FROM namche.sessions WHERE expires_at<now()`;
    await sql`INSERT INTO namche.sessions(token_hash,admin_id,expires_at) VALUES(${digest(token)},${account.id},now()+interval '8 hours')`;
  }
  (await cookies()).set(cookie, token, { httpOnly: true, secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict', path: '/', maxAge: lifetime });
  return true;
}

export async function session(): Promise<Staff | null> {
  const token = (await cookies()).get(cookie)?.value;
  if (!token) return null;
  if (useMySQL && token.startsWith('m.')) {
    const [staff] = await rows(await mysqlDatabase(), `SELECT a.id,a.username FROM staff_sessions s
      JOIN staff_accounts a ON a.id=s.admin_id WHERE s.token_hash=? AND s.expires_at>UTC_TIMESTAMP()`, [digest(token)]);
    return staff ? { id: staff.id, username: staff.username } : null;
  }
  // A browser with a pre-cutover cookie must still be able to reach the login form.
  const [staff] = await sql`SELECT a.id,a.username FROM namche.sessions s JOIN namche.admins a ON a.id=s.admin_id
    WHERE s.token_hash=${digest(token)} AND s.expires_at>now()`.catch(() => []);
  if (!staff || (useMySQL && staff.id === 'owner')) return null;
  return { id: staff.id, username: staff.username };
}

export async function signOut() {
  const jar = await cookies();
  const token = jar.get(cookie)?.value;
  if (token) {
    if (useMySQL && token.startsWith('m.')) {
      await (await mysqlDatabase()).execute('DELETE FROM staff_sessions WHERE token_hash=?', [digest(token)]);
    } else {
      await sql`DELETE FROM namche.sessions WHERE token_hash=${digest(token)}`;
    }
  }
  jar.delete(cookie);
}

export async function changePassword(admin: Staff, current: string, password: string) {
  const changed = useMySQL && admin.id === 'owner'
    ? await mysqlWrite(async tx => {
        const [row] = await rows(tx, 'SELECT password_hash FROM staff_accounts WHERE id=? FOR UPDATE', [admin.id]);
        if (!row || !verifyPassword(current, row.password_hash)) return false;
        await tx.execute('UPDATE staff_accounts SET password_hash=? WHERE id=?', [hashPassword(password),admin.id]);
        await tx.execute('DELETE FROM staff_sessions WHERE admin_id=?', [admin.id]);
        return true;
      })
    : await sql.begin(async tx => {
        const [row] = await tx`SELECT password_hash FROM namche.admins WHERE id=${admin.id} FOR UPDATE`;
        if (!row || !verifyPassword(current, row.password_hash)) return false;
        await tx`UPDATE namche.admins SET password_hash=${hashPassword(password)} WHERE id=${admin.id}`;
        await tx`DELETE FROM namche.sessions WHERE admin_id=${admin.id}`;
        return true;
      });
  if (changed) (await cookies()).delete(cookie);
  return changed;
}

export function sameOrigin(request:Request){const origin=request.headers.get('origin');if(!origin)return false;try{const parsed=new URL(origin);if(!['http:','https:'].includes(parsed.protocol))return false;if(process.env.APP_ORIGIN)return parsed.origin===new URL(process.env.APP_ORIGIN).origin;return parsed.host===request.headers.get('host');}catch{return false;}}
export async function rateLimit(key:string,max:number,minutes:number){
  if (useMySQL && (key.startsWith('booking:') || key === 'bookings-global' || key.startsWith('login:') || key.startsWith('password:'))) return mysqlBookingLimit(key, max, minutes);
  const result=await sql`insert into namche.rate_limits(key,count,expires_at) values(${key},1,now()+${minutes}*interval '1 minute') on conflict(key) do update set count=case when namche.rate_limits.expires_at<now() then 1 else namche.rate_limits.count+1 end,expires_at=case when namche.rate_limits.expires_at<now() then excluded.expires_at else namche.rate_limits.expires_at end returning count`;return result[0].count<=max;}
