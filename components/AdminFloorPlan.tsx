'use client';

import { useMemo, useState } from 'react';
import { X } from 'lucide-react';
import { getTableLabel, TABLE_BY_ID } from '@/lib/floor-plan';
import FloorPlan3D, { type FloorPlanOccupancy } from './FloorPlan3D';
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
};

export default function AdminFloorPlan({
  reservations,
  assigningReservation,
  onCancelAssign,
  onAssignTable,
  busy,
}: {
  reservations: AdminReservation[];
  assigningReservation: AdminReservation | null;
  onCancelAssign: () => void;
  onAssignTable: (reservationId: string, tableId: string | null) => Promise<boolean>;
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
  const [inspectedTableId, setInspectedTableId] = useState<string | null>(null);

  const viewDate = assigningReservation ? assigningReservation.date : manualDate || defaultDate;

  const occupancyByTable = useMemo(() => {
    const map: Record<string, FloorPlanOccupancy[]> = {};
    for (const r of reservations) {
      if (r.date !== viewDate) continue;
      if (r.status !== 'pending' && r.status !== 'confirmed') continue;
      if (!r.table_id) continue;
      if (!map[r.table_id]) map[r.table_id] = [];
      map[r.table_id].push({
        id: r.id,
        name: r.name,
        time: r.time,
        guests: r.guests,
        status: r.status,
      });
    }
    return map;
  }, [reservations, viewDate]);

  const inspectedTable = inspectedTableId ? TABLE_BY_ID.get(inspectedTableId) || null : null;
  const inspectedBookings = inspectedTableId
    ? reservations.filter(
        r => r.date === viewDate && r.table_id === inspectedTableId && (r.status === 'pending' || r.status === 'confirmed'),
      )
    : [];

  return (
    <section className={styles.panel} aria-label="3D Dining Room Floor Plan">
      <div className={styles.header}>
        <div>
          <span className={styles.eyebrow}>3D FLOOR PLAN &amp; TABLE ASSIGNMENT</span>
          <h2>Dining Room Seating Map</h2>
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
            <button type="button" className={styles.cancelAssign} onClick={onCancelAssign} disabled={busy}>
              <X size={15} aria-hidden="true" />
              Cancel table pick
            </button>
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
        selectedTableId={assigningReservation?.table_id || inspectedTableId}
        occupancyByTable={occupancyByTable}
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
        onSelectTable={async tableId => {
          if (!tableId) return;
          if (assigningReservation) {
            const ok = await onAssignTable(assigningReservation.id, tableId);
            if (ok) {
              setInspectedTableId(tableId);
              onCancelAssign();
            }
            return;
          }
          setInspectedTableId(curr => (curr === tableId ? null : tableId));
        }}
      />

      {inspectedTable && !assigningReservation && (
        <div className={styles.detailCard} aria-live="polite">
          <div className={styles.detailTop}>
            <div>
              <strong>{getTableLabel(inspectedTable.id)}</strong>
              <span>
                {inspectedTable.zone} · Seats {inspectedTable.minGuests}–{inspectedTable.capacity} guests · {viewDate}
              </span>
            </div>
            <button type="button" className={styles.closeDetail} onClick={() => setInspectedTableId(null)}>
              Close
            </button>
          </div>
          {inspectedBookings.length === 0 ? (
            <p className={styles.emptyDetail}>No active reservations assigned to this table on {viewDate}.</p>
          ) : (
            <ul className={styles.bookingList}>
              {inspectedBookings.map(b => (
                <li key={b.id}>
                  <div>
                    <strong>
                      {b.name} · {b.time} ({b.guests} guests)
                    </strong>
                    <span>
                      Status: {b.status} · #{b.id.slice(0, 8).toUpperCase()}
                    </span>
                  </div>
                  <button
                    type="button"
                    className={styles.unassignBtn}
                    disabled={busy}
                    onClick={() => void onAssignTable(b.id, null)}
                  >
                    Unassign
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
