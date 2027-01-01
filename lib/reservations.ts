import { randomUUID } from 'node:crypto';
import type { z } from 'zod';
import { sql } from './db';
import { useMySQL, historyPending } from './booking-mysql';
import { mysqlClosedDates, mysqlStaffClosures, mysqlBookedSeats, mysqlCreate, mysqlAssign, mysqlChangeClosure } from './mysql-reservations';
import type { reservationSchema } from './validation';
import { reservationDateRange } from './reservation-dates';
import { normalizeSeatIds, summarizeTableGroup, TABLE_OVERLAP_MINUTES, timesOverlap } from './floor-plan';

type ReservationInput = z.infer<typeof reservationSchema>;

export async function isReservationDateClosed(date: string) {
  return Boolean(await getReservationClosure(date));
}

export async function getReservationClosure(date: string) {
  if (useMySQL) return (await mysqlClosedDates(date, date))[0] ?? null;
  const rows = await sql`select to_char(date,'YYYY-MM-DD') as date,public_reason as reason from namche.reservation_closures where date=${date}::date`;
  return rows[0] ? { date: rows[0].date as string, reason: rows[0].reason as string } : null;
}

export async function closedReservationDates() {
  const { today, maxDate } = reservationDateRange();
  if (useMySQL) {
    const closures = await mysqlClosedDates(today, maxDate);
    return { closedDates: closures.map(row => row.date), closures, today, maxDate, historyPending: historyPending() };
  }
  const rows = await sql`select to_char(date,'YYYY-MM-DD') as date,public_reason as reason from namche.reservation_closures where date between ${today}::date and ${maxDate}::date order by date`;
  const closures = rows.map(row => ({ date: row.date as string, reason: row.reason as string }));
  return { closedDates: closures.map(row => row.date), closures, today, maxDate };
}

export async function reservationClosures() {
  const { today, maxDate } = reservationDateRange();
  if (useMySQL) return { closures: await mysqlStaffClosures(today), today, maxDate };
  const closures = await sql`select to_char(c.date,'YYYY-MM-DD') as date,c.reason,c.public_reason,
    (select count(*)::int from namche.reservations r where r.date=c.date and r.status in ('pending','confirmed')) as active_reservations
    from namche.reservation_closures c where c.date>=${today}::date order by c.date`;
  return { closures, today, maxDate };
}

export async function getBookedSeatsForSlot(date: string, time?: string): Promise<string[]> {
  if (useMySQL) return mysqlBookedSeats(date, time);
  const rows = await sql<{ seat_ids: string[]; time: string }[]>`
    select seat_ids, to_char(time, 'HH24:MI') as time
    from namche.reservations
    where date = ${date}::date
      and status in ('pending', 'confirmed')
      and cardinality(seat_ids) > 0
  `;
  const booked = new Set<string>();
  for (const row of rows) {
    if (!time || timesOverlap(row.time, time, TABLE_OVERLAP_MINUTES)) {
      for (const id of row.seat_ids || []) booked.add(id);
    }
  }
  return [...booked];
}

/** All booking and availability mutations take the same per-date transaction lock. */
export async function createReservation(data: ReservationInput): Promise<string | null> {
  return (await createReservationResult(data)).id;
}

/** Capture the public explanation and seat lock under the same date lock as the booking. */
export async function createReservationResult(
  data: ReservationInput,
  marketingOptIn = false,
): Promise<{ id: string | null; closedReason: string | null; tableTaken?: boolean; tableError?: string }> {
  const seatIds = normalizeSeatIds(data.seat_ids);
  if (seatIds.length > data.guests) {
    return {
      id: null,
      closedReason: null,
      tableError: `You selected ${seatIds.length} seats for ${data.guests} ${data.guests === 1 ? 'guest' : 'guests'}. Please select up to ${data.guests}.`,
    };
  }
  const tableId = summarizeTableGroup(seatIds) || (data.table_id && data.table_id.trim() ? data.table_id.trim() : null);
  if (useMySQL) return mysqlCreate(data, tableId, seatIds, marketingOptIn);

  return sql.begin(async tx => {
    await tx`select pg_advisory_xact_lock(748230, ${data.date}::date - date '2000-01-01')`;
    const closed = await tx`select public_reason from namche.reservation_closures where date=${data.date}::date`;
    if (closed.length) return { id: null, closedReason: closed[0].public_reason as string };

    if (seatIds.length > 0) {
      const existing = await tx<{ id: string }[]>`
        select id from namche.reservations
        where date = ${data.date}::date
          and status in ('pending', 'confirmed')
          and seat_ids && ${seatIds}::text[]
          and abs(extract(epoch from (time - ${data.time}::time))) < ${TABLE_OVERLAP_MINUTES * 60}
        limit 1
      `;
      if (existing.length) {
        return { id: null, closedReason: null, tableTaken: true };
      }
    }

    const id = randomUUID();
    await tx`insert into namche.reservations(id,name,email,phone,date,time,guests,notes,table_id,seat_ids)
      values(${id},${data.name},${data.email.toLowerCase()},${data.phone},${data.date},${data.time},${data.guests},${data.notes},${tableId},${seatIds})`;
    return { id, closedReason: null };
  });
}

export async function assignReservationTable(
  id: string,
  rawSeatIds: string[],
): Promise<
  | { status: 404 }
  | { status: 409; conflictName: string }
  | { status: 200; reservation: { id: string; table_id: string | null; seat_ids: string[]; date: string; time: string } }
> {
  const seatIds = normalizeSeatIds(rawSeatIds);
  const tableId = summarizeTableGroup(seatIds);
  if (useMySQL) return mysqlAssign(id, tableId, seatIds);

  return sql.begin(async tx => {
    const existingRows = await tx<{ id: string; date: string; time: string; status: string }[]>`
      select id, to_char(date, 'YYYY-MM-DD') as date, to_char(time, 'HH24:MI') as time, status
      from namche.reservations
      where id = ${id}
    `;
    if (!existingRows.length) return { status: 404 as const };
    const target = existingRows[0];

    await tx`select pg_advisory_xact_lock(748230, ${target.date}::date - date '2000-01-01')`;

    if (seatIds.length > 0 && (target.status === 'pending' || target.status === 'confirmed')) {
      const conflicts = await tx<{ name: string }[]>`
        select name from namche.reservations
        where id <> ${id}
          and date = ${target.date}::date
          and status in ('pending', 'confirmed')
          and seat_ids && ${seatIds}::text[]
          and abs(extract(epoch from (time - ${target.time}::time))) < ${TABLE_OVERLAP_MINUTES * 60}
        limit 1
      `;
      if (conflicts.length) {
        return { status: 409 as const, conflictName: conflicts[0].name };
      }
    }

    const [updated] = await tx<{ id: string; table_id: string | null; seat_ids: string[]; date: string; time: string }[]>`
      update namche.reservations
      set seat_ids = ${seatIds}, table_id = ${tableId}
      where id = ${id}
      returning id, table_id, seat_ids, to_char(date, 'YYYY-MM-DD') as date, to_char(time, 'HH24:MI') as time
    `;
    return { status: 200 as const, reservation: updated };
  });
}

export async function closeReservationDate(date: string, reason: string, adminId: string, publicReason = '') {
  if (useMySQL) return mysqlChangeClosure('close', date, reason, publicReason, adminId);
  return sql.begin(async tx => {
    await tx`select pg_advisory_xact_lock(748230, ${date}::date - date '2000-01-01')`;
    await tx`insert into namche.reservation_closures(date,reason,public_reason,created_by) values(${date},${reason},${publicReason},${adminId})
      on conflict(date) do update set reason=excluded.reason,public_reason=excluded.public_reason,updated_at=now()`;
    const [row] = await tx`select count(*)::int as count from namche.reservations where date=${date}::date and status in ('pending','confirmed')`;
    return row.count as number;
  });
}

export async function updateReservationClosure(date: string, reason: string, publicReason: string) {
  if (useMySQL) return mysqlChangeClosure('edit', date, reason, publicReason);
  return sql.begin(async tx => {
    await tx`select pg_advisory_xact_lock(748230, ${date}::date - date '2000-01-01')`;
    const rows = await tx`update namche.reservation_closures set reason=${reason},public_reason=${publicReason},updated_at=now() where date=${date}::date returning date`;
    if (!rows.length) return null;
    const [row] = await tx`select count(*)::int as count from namche.reservations where date=${date}::date and status in ('pending','confirmed')`;
    return row.count as number;
  });
}

export async function reopenReservationDate(date: string) {
  if (useMySQL) {
    await mysqlChangeClosure('reopen', date);
    return;
  }
  await sql.begin(async tx => {
    await tx`select pg_advisory_xact_lock(748230, ${date}::date - date '2000-01-01')`;
    await tx`delete from namche.reservation_closures where date=${date}::date`;
  });
}
