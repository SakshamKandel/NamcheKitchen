import { randomUUID } from 'node:crypto';
import type { PoolConnection } from 'mysql2/promise';
import type { z } from 'zod';
import type { reservationSchema } from './validation';
import { bookingDatabase, bookingWrite, historyPending, mysqlWrite, rows } from './booking-mysql';
import { timesOverlap } from './floor-plan';

function seats(value: string | string[]) {
  return (typeof value === 'string' ? JSON.parse(value) : value) as string[];
}

export async function mysqlClosedDates(from: string, to: string) {
  return (await rows(await bookingDatabase(),
    'SELECT date,public_reason AS reason FROM reservation_closures WHERE date BETWEEN ? AND ? ORDER BY date',
    [from, to])).map(r => ({ date: String(r.date), reason: String(r.reason) }));
}

export async function mysqlStaffClosures(today: string) {
  return rows(await bookingDatabase(), `SELECT c.date,c.reason,c.public_reason,
    (SELECT COUNT(*) FROM reservations r WHERE r.date=c.date AND r.status IN ('pending','confirmed')) AS active_reservations
    FROM reservation_closures c WHERE c.date>=? ORDER BY c.date`, [today]);
}

export function mysqlChangeClosure(action: 'close' | 'edit' | 'reopen', date: string, reason = '', publicReason = '', adminId = '') {
  return bookingWrite(async tx => {
    if (historyPending()) throw new Error('Closure import pending');
    if (action === 'reopen') {
      await tx.execute('DELETE FROM reservation_closures WHERE date=?', [date]);
      return null;
    }
    if (action === 'edit' && !(await rows(tx, 'SELECT date FROM reservation_closures WHERE date=?', [date])).length) return null;
    await tx.execute(`INSERT INTO reservation_closures (date,reason,public_reason,created_by,created_at,updated_at)
      VALUES (?,?,?,?,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6)) ON DUPLICATE KEY UPDATE
      reason=VALUES(reason),public_reason=VALUES(public_reason),updated_at=UTC_TIMESTAMP(6)`,
      [date, reason, publicReason, adminId]);
    const [result] = await rows(tx, "SELECT COUNT(*) AS total FROM reservations WHERE date=? AND status IN ('pending','confirmed')", [date]);
    return Number(result.total);
  });
}

async function activeSeats(date: string, time?: string, tx?: PoolConnection) {
  const list = await rows(tx ?? await bookingDatabase(),
    `SELECT id,name,seat_ids,TIME_FORMAT(time,'%H:%i') AS slot FROM reservations
     WHERE date=? AND status IN ('pending','confirmed') AND JSON_LENGTH(seat_ids)>0`, [date]);
  return list.filter(r => !time || timesOverlap(r.slot, time))
    .map(r => ({ id: String(r.id), name: String(r.name), seats: seats(r.seat_ids) }));
}

export async function mysqlBookedSeats(date: string, time?: string) {
  return [...new Set((await activeSeats(date, time)).flatMap(r => r.seats))];
}

export async function mysqlCreate(data: z.infer<typeof reservationSchema>, table: string | null, selected: string[], optIn=false) {
  const marketing = optIn ? await import('./marketing-store') : null;
  if (marketing) await marketing.marketingDb();
  return bookingWrite(async tx => {
    const [closure] = await rows(tx, 'SELECT public_reason FROM reservation_closures WHERE date=?', [data.date]);
    if (closure) return { id: null, closedReason: String(closure.public_reason) };
    if (selected.length && (await activeSeats(data.date, data.time, tx)).some(r => r.seats.some(s => selected.includes(s)))) {
      return { id: null, closedReason: null, tableTaken: true };
    }
    const id = randomUUID();
    await tx.execute(`INSERT INTO reservations
      (id,name,email,phone,date,time,guests,notes,cancellation_note,table_id,seat_ids,created_at)
      VALUES (?,?,?,?,?,?,?,?,'',?,?,UTC_TIMESTAMP(6))`,
      [id,data.name,data.email.toLowerCase(),data.phone,data.date,data.time,data.guests,data.notes,table,JSON.stringify(selected)]);
    if (marketing) await marketing.bookingConsent(tx,data.email,id);
    return { id, closedReason: null };
  });
}

export function mysqlAssign(id: string, table: string | null, selected: string[]) {
  return bookingWrite(async tx => {
    if (historyPending()) throw new Error('Seat import pending');
    const [target] = await rows(tx, "SELECT date,TIME_FORMAT(time,'%H:%i') AS slot,status FROM reservations WHERE id=?", [id]);
    if (!target) return { status: 404 as const };
    if (selected.length && ['pending', 'confirmed'].includes(target.status)) {
      const conflict = (await activeSeats(target.date, target.slot, tx))
        .find(r => r.id !== id && r.seats.some(s => selected.includes(s)));
      if (conflict) return { status: 409 as const, conflictName: conflict.name };
    }
    await tx.execute('UPDATE reservations SET table_id=?,seat_ids=? WHERE id=?', [table,JSON.stringify(selected),id]);
    return { status: 200 as const, reservation: { id, table_id: table, seat_ids: selected, date: target.date, time: target.slot } };
  });
}

const fields = "id,name,email,phone,date,TIME_FORMAT(time,'%H:%i') AS time,guests,notes,status";

export async function mysqlReservations(limit?: number) {
  const db = await bookingDatabase();
  if (limit !== undefined) {
    return rows(db, `SELECT ${fields},created_at FROM reservations ORDER BY date DESC,time DESC,created_at DESC LIMIT ?`, [String(limit)]);
  }
  const list = await rows(db, `SELECT ${fields},cancellation_note,table_id,seat_ids FROM reservations ORDER BY date DESC,time DESC`);
  return list.map(r => ({ ...r, seat_ids: seats(r.seat_ids) }));
}

export function mysqlStatus(id: string, status: string, note: string) {
  return bookingWrite(async tx => {
    if (historyPending() && status === 'confirmed') throw new Error('Availability import pending');
    await tx.execute('UPDATE reservations SET status=?,cancellation_note=? WHERE id=?', [status,note,id]);
    return rows(tx, `SELECT ${fields},cancellation_note FROM reservations WHERE id=?`, [id]);
  });
}

export function mysqlBookingLimit(key: string, max: number, minutes: number) {
  return mysqlWrite(async tx => {
    await tx.execute('DELETE FROM booking_limits WHERE expires_at<=UTC_TIMESTAMP()');
    await tx.execute(`INSERT INTO booking_limits (bucket,hits,expires_at) VALUES (?,1,TIMESTAMPADD(MINUTE,?,UTC_TIMESTAMP()))
      ON DUPLICATE KEY UPDATE hits=hits+1`, [key, minutes]);
    const [row] = await rows(tx, 'SELECT hits FROM booking_limits WHERE bucket=?', [key]);
    return row.hits <= max;
  });
}
