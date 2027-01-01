import mysql, { type Pool, type PoolConnection, type RowDataPacket } from 'mysql2/promise';
import { sql } from './db';

export const useMySQL = Boolean(process.env.BOOKING_MYSQL_URL);

const tables = [
  `CREATE TABLE IF NOT EXISTS staff_accounts (
    id VARCHAR(64) PRIMARY KEY, username VARCHAR(100) NOT NULL UNIQUE, password_hash VARCHAR(200) NOT NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin`,
  `CREATE TABLE IF NOT EXISTS staff_sessions (
    token_hash CHAR(64) PRIMARY KEY, admin_id VARCHAR(64) NOT NULL, expires_at DATETIME NOT NULL,
    INDEX expiry (expires_at), FOREIGN KEY (admin_id) REFERENCES staff_accounts(id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin`,
  `CREATE TABLE IF NOT EXISTS booking_import (
    id TINYINT PRIMARY KEY, imported_at DATETIME(6), reservation_count INT, closure_count INT
  ) ENGINE=InnoDB`,
  `CREATE TABLE IF NOT EXISTS reservations (
    id CHAR(36) PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL, phone TEXT NOT NULL,
    date DATE NOT NULL, time TIME(6) NOT NULL, guests INT NOT NULL, notes TEXT NOT NULL,
    status ENUM('pending','confirmed','cancelled','completed') NOT NULL DEFAULT 'pending',
    cancellation_note TEXT NOT NULL, table_id VARCHAR(32), seat_ids JSON NOT NULL,
    created_at DATETIME(6) NOT NULL, INDEX by_date (date,time)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  `CREATE TABLE IF NOT EXISTS reservation_closures (
    date DATE PRIMARY KEY, reason TEXT NOT NULL, public_reason TEXT NOT NULL, created_by TEXT,
    created_at DATETIME(6) NOT NULL, updated_at DATETIME(6) NOT NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  `CREATE TABLE IF NOT EXISTS booking_limits (
    bucket VARCHAR(100) PRIMARY KEY, hits INT NOT NULL, expires_at DATETIME NOT NULL, INDEX expiry (expires_at)
  ) ENGINE=InnoDB`,
];

type Connection = Pool | PoolConnection;
export async function rows(db: Connection, text: string, args: (string | number)[] = []) {
  return (await db.execute<RowDataPacket[]>(text, args))[0];
}

let pool: Pool | undefined;
let setup: Promise<void> | undefined;
let imported = false;
let quotaBlocked = false;
// Leave legacy imports off after the independent MySQL cutover.
const importLegacy = process.env.IMPORT_NEON_HISTORY === 'true';
export const historyPending = () => useMySQL && importLegacy && !imported;
export const hasBookingHistory = () => imported;
let retryAt = 0;
let pending: Promise<void> | undefined;

function connect() {
  const url = new URL(process.env.BOOKING_MYSQL_URL!);
  if (url.protocol !== 'mysql:' || !url.username || !url.password || url.pathname.length <= 1) {
    throw new Error('Invalid booking database configuration');
  }
  return mysql.createPool({
    host: url.hostname, port: Number(url.port || 3306),
    user: decodeURIComponent(url.username), password: decodeURIComponent(url.password),
    database: decodeURIComponent(url.pathname.slice(1)), charset: 'utf8mb4',
    ssl: ['127.0.0.1', 'localhost'].includes(url.hostname) ? undefined : { rejectUnauthorized: true },
    dateStrings: true, timezone: 'Z', connectionLimit: 4, connectTimeout: 5000, multipleStatements: false,
  });
}

async function prepare(db: Pool) {
  for (const ddl of tables) await db.query(ddl);
  await db.query('INSERT IGNORE INTO booking_import (id) VALUES (1)');
  imported = Boolean((await rows(db, 'SELECT imported_at FROM booking_import WHERE id=1'))[0]?.imported_at);
}

// Serialize short writes across Node workers, including the one-time history import.
async function locked<T>(db: Pool, task: (tx: PoolConnection) => Promise<T>): Promise<T> {
  const tx = await db.getConnection();
  try {
    await tx.beginTransaction();
    await tx.query('SELECT id FROM booking_import WHERE id=1 FOR UPDATE');
    const result = await task(tx);
    await tx.commit();
    return result;
  } catch (error) {
    await tx.rollback();
    throw error;
  } finally {
    tx.release();
  }
}

async function importHistory(db: Pool) {
  if ((await rows(db, 'SELECT imported_at FROM booking_import WHERE id=1'))[0]?.imported_at) {
    imported = true;
    return;
  }
  // One consistent read, with no date/status filter, no emails and no changes to Neon.
  const { bookings, closures } = await sql.begin('isolation level repeatable read read only', async pg => {
    const bookings = await pg`SELECT id,name,email,phone,to_char(date,'YYYY-MM-DD') as date,
      to_char(time,'HH24:MI:SS.US') as time,guests,notes,status,cancellation_note,table_id,seat_ids,
      to_char(created_at at time zone 'UTC','YYYY-MM-DD HH24:MI:SS.US') as created_at
      FROM namche.reservations ORDER BY created_at,id`;
    const closures = await pg`SELECT to_char(date,'YYYY-MM-DD') as date,reason,public_reason,created_by,
      to_char(created_at at time zone 'UTC','YYYY-MM-DD HH24:MI:SS.US') as created_at,
      to_char(updated_at at time zone 'UTC','YYYY-MM-DD HH24:MI:SS.US') as updated_at
      FROM namche.reservation_closures`;
    return { bookings, closures };
  });
  await locked(db, async tx => {
    const [state] = await rows(tx, 'SELECT imported_at FROM booking_import WHERE id=1');
    if (state.imported_at) return;
    // Email recoveries have a generated UUID with the original short reference.
    // Reconcile only a matching guest and slot, preserving the later staff decision.
    for (const r of bookings) {
      const recovered = await rows(tx,`SELECT id FROM reservations WHERE LEFT(id,8)=LEFT(?,8) AND email=?
        AND date=? AND time=? AND notes LIKE 'Recovered from email.%'`,[r.id,r.email,r.date,r.time]);
      if (recovered.length === 1) {
        await tx.execute('UPDATE reservations SET id=?,created_at=?,table_id=?,seat_ids=?,notes=CONCAT(notes,CHAR(10),?) WHERE id=?',
          [r.id,r.created_at,r.table_id,JSON.stringify(r.seat_ids),r.notes,recovered[0].id]);
        continue;
      }
      await tx.execute(`INSERT INTO reservations
        (id,name,email,phone,date,time,guests,notes,status,cancellation_note,table_id,seat_ids,created_at)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        [r.id,r.name,r.email,r.phone,r.date,r.time,r.guests,r.notes,r.status,r.cancellation_note,
          r.table_id,JSON.stringify(r.seat_ids),r.created_at]);
    }
    for (const c of closures) {
      await tx.execute(`INSERT INTO reservation_closures
        (date,reason,public_reason,created_by,created_at,updated_at) VALUES (?,?,?,?,?,?)`,
        [c.date,c.reason,c.public_reason,c.created_by,c.created_at,c.updated_at]);
    }
    const ids = new Set((await rows(tx, 'SELECT id FROM reservations')).map(r => r.id));
    const dates = new Set((await rows(tx, 'SELECT date FROM reservation_closures')).map(r => r.date));
    if (bookings.some(r => !ids.has(r.id)) || closures.some(c => !dates.has(c.date))) {
      throw new Error('Incomplete booking history');
    }
    await tx.execute(`UPDATE booking_import SET imported_at=UTC_TIMESTAMP(6),
      reservation_count=?, closure_count=? WHERE id=1`, [bookings.length, closures.length]);
  });
  imported = true;
}

// Staff authentication must work even before the Neon history can be read.
export async function mysqlDatabase() {
  const db = pool ??= connect();
  setup ??= prepare(db).catch(error => { setup = undefined; throw error; });
  await setup;
  return db;
}

export async function mysqlWrite<T>(task: (tx: PoolConnection) => Promise<T>) {
  return locked(await mysqlDatabase(), task);
}

export async function bookingDatabase() {
  const db = await mysqlDatabase();
  if (!importLegacy) return db;
  if (!imported && Date.now() >= retryAt) {
    pending ??= importHistory(db).catch(error => {
      quotaBlocked = error?.code === '53000';
      retryAt = Date.now() + 60_000;
      console.error('Booking history import pending', error?.code);
    }).finally(() => { pending = undefined; });
    await pending;
  }
  // During the Neon quota outage only pending requests can be collected.
  if (!imported && !quotaBlocked) throw new Error('Booking history import pending');
  return db;
}

export async function bookingWrite<T>(task: (tx: PoolConnection) => Promise<T>) {
  return locked(await bookingDatabase(), task);
}
