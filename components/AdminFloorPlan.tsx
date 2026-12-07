'use client';

import { useMemo, useState } from 'react';
import { Check, X } from 'lucide-react';
import { formatSeatSelection, SEAT_BY_ID } from '@/lib/floor-plan';
import FloorPlan3D, { type SeatOccupancy } from './FloorPlan3D';
import styles from './AdminFloorPlan.module.css';

export type AdminReservation = {
  id: string;
  name: string;
  email: string;
  phone: string;
  date: string;
  time: string;
  guests: number;
  notes: string;
  status: string;
  cancellation_note?: string;
  table_id?: string | null;
  seat_ids?: string[];
};

export default function AdminFloorPlan({
  reservations,
  assigningReservation,
  draftSeatIds,
  onChangeDraftSeats,
  onCancelAssign,
  onAssignSeats,
  busy,
}: {
  reservations: AdminReservation[];
  assigningReservation: AdminReservation | null;
  draftSeatIds: string[];
  onChangeDraftSeats: (seatIds: string[]) => void;
  onCancelAssign: () => void;
  onAssignSeats: (reservationId: string, seatIds: string[]) => Promise<boolean>;
  busy: boolean;
}) {
  const activeDates = useMemo(() => {
    return [...new Set(reservations.filter(r => r.status === 'pending' || r.status === 'confirmed').map(r => r.date))].sort();
  }, [reservations]);

  const defaultDate = useMemo(() => {
    const todayOttawa = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Toronto' }).format(new Date());
    return activeDates.find(d => d >= todayOttawa) || activeDates[0] || todayOttawa;
  }, [activeDates]);

  const [manualDate, setManualDate] = useState<string>('');
  const [inspectedSeatId, setInspectedSeatId] = useState<string | null>(null);

  const viewDate = assigningReservation ? assigningReservation.date : manualDate || defaultDate;

  const occupancyBySeat = useMemo(() => {
    const map: Record<string, SeatOccupancy[]> = {};
    for (const r of reservations) {
      if (r.date !== viewDate) continue;
      if (r.status !== 'pending' && r.status !== 'confirmed') continue;
      if (assigningReservation && r.id === assigningReservation.id) continue;
      const seats = r.seat_ids || [];
      for (const seatId of seats) {
        if (!map[seatId]) map[seatId] = [];
        map[seatId].push({
          id: r.id,
          name: r.name,
          time: r.time,
          guests: r.guests,
          status: r.status,
          seatIds: seats,
        });
      }
    }
    return map;
  }, [reservations, viewDate, assigningReservation]);

  const inspectedSeat = inspectedSeatId ? SEAT_BY_ID.get(inspectedSeatId) || null : null;
  const inspectedBookings = inspectedSeatId
    ? reservations.filter(
        r =>
          r.date === viewDate &&
          (r.seat_ids || []).includes(inspectedSeatId) &&
          (r.status === 'pending' || r.status === 'confirmed'),
      )
    : [];

  return (
    <section className={styles.panel} aria-label="Dining Room Seat Map">
      <div className={styles.header}>
        <div>
          <span className={styles.eyebrow}>FLOOR PLAN &amp; SEAT ASSIGNMENT</span>
          <h2>Dining Room Seat Map</h2>
        </div>

        <div className={styles.controls}>
          <label className={styles.datePicker}>
            <span>Viewing date</span>
            <input
              type="date"
              value={viewDate}
              onChange={e => setManualDate(e.target.value)}
              disabled={Boolean(assigningReservation)}
            />
          </label>
          {assigningReservation && (
            <>
              <button
                type="button"
                className={styles.saveAssign}
                disabled={busy}
                onClick={async () => {
                  const ok = await onAssignSeats(assigningReservation.id, draftSeatIds);
                  if (ok) onCancelAssign();
                }}
              >
                <Check size={15} aria-hidden="true" />
                Save Seats
              </button>
              <button type="button" className={styles.cancelAssign} onClick={onCancelAssign} disabled={busy}>
                <X size={15} aria-hidden="true" />
                Cancel
              </button>
            </>
          )}
        </div>
      </div>

      {activeDates.length > 0 && !assigningReservation && (
        <div className={styles.quickDates} aria-label="Dates with active reservations">
          <span>Active dates:</span>
          {activeDates.slice(0, 8).map(d => (
            <button
              key={d}
              type="button"
              aria-pressed={viewDate === d}
              onClick={() => setManualDate(d)}
            >
              {d}
            </button>
          ))}
        </div>
      )}

      <FloorPlan3D
        mode="admin"
        selectedSeatIds={assigningReservation ? draftSeatIds : inspectedSeatId ? [inspectedSeatId] : []}
        occupancyBySeat={occupancyBySeat}
        assigningGuest={
          assigningReservation
            ? {
                id: assigningReservation.id,
                name: assigningReservation.name,
                guests: assigningReservation.guests,
              }
            : null
        }
        disabled={busy}
        onChangeSeats={assigningReservation ? onChangeDraftSeats : undefined}
        onInspectSeat={seatId => setInspectedSeatId(curr => (curr === seatId ? null : seatId))}
      />

      {inspectedSeat && !assigningReservation && (
        <div className={styles.detailCard} aria-live="polite">
          <div className={styles.detailTop}>
            <div>
              <strong>{inspectedSeat.label}</strong>
              <span>{viewDate}</span>
            </div>
            <button type="button" className={styles.closeDetail} onClick={() => setInspectedSeatId(null)}>
              Close
            </button>
          </div>
          {inspectedBookings.length === 0 ? (
            <p className={styles.emptyDetail}>No active reservations assigned to this seat on {viewDate}.</p>
          ) : (
            <ul className={styles.bookingList}>
              {inspectedBookings.map(b => (
                <li key={b.id}>
                  <div>
                    <strong>
                      {b.name} · {b.time} ({b.guests} guests)
                    </strong>
                    <span>
                      {formatSeatSelection(b.seat_ids, b.table_id)} · {b.status} · #{b.id.slice(0, 8).toUpperCase()}
                    </span>
                  </div>
                  <button
                    type="button"
                    className={styles.unassignBtn}
                    disabled={busy}
                    onClick={() => void onAssignSeats(b.id, [])}
                  >
                    Clear seats
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}
