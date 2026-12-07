'use client';

import { useState } from 'react';
import { Check } from 'lucide-react';
import {
  formatSeatSelection,
  SEAT_BY_ID,
  SEAT_GROUPS,
  type SeatGroupId,
} from '@/lib/floor-plan';
import styles from './FloorPlan3D.module.css';

export type SeatOccupancy = {
  id: string;
  name: string;
  time: string;
  guests: number;
  status: string;
  seatIds: string[];
};

type FloorPlan3DProps = {
  mode: 'client' | 'admin';
  guests?: number;
  selectedSeatIds?: string[];
  bookedSeatIds?: string[];
  occupancyBySeat?: Record<string, SeatOccupancy[]>;
  assigningGuest?: { id: string; name: string; guests: number } | null;
  onChangeSeats?: (seatIds: string[]) => void;
  onInspectSeat?: (seatId: string) => void;
  disabled?: boolean;
};

export default function FloorPlan3D({
  mode,
  guests = 2,
  selectedSeatIds = [],
  bookedSeatIds = [],
  occupancyBySeat = {},
  assigningGuest = null,
  onChangeSeats,
  onInspectSeat,
  disabled = false,
}: FloorPlan3DProps) {
  const [tilt3d, setTilt3d] = useState(false);

  const selectedSet = new Set(selectedSeatIds);
  const bookedSet = new Set(bookedSeatIds);
  const maxSelectable = mode === 'client' ? Math.min(Math.max(guests, 1), 13) : 13;

  function toggleSeat(seatId: string) {
    if (disabled) return;
    if (mode === 'admin' && !assigningGuest) {
      onInspectSeat?.(seatId);
      return;
    }
    if (mode === 'client' && bookedSet.has(seatId)) return;
    if (!onChangeSeats) return;

    if (selectedSet.has(seatId)) {
      onChangeSeats(selectedSeatIds.filter(id => id !== seatId));
      return;
    }

    if (mode === 'client' && selectedSeatIds.length >= maxSelectable) {
      onChangeSeats([...selectedSeatIds.slice(1), seatId]);
      return;
    }

    onChangeSeats([...selectedSeatIds, seatId]);
  }

  function selectTableGroup(groupId: SeatGroupId) {
    if (disabled || !onChangeSeats) return;
    if (mode === 'admin' && !assigningGuest) return;
    const groupSeats = SEAT_GROUPS[groupId].seatIds.filter(id => !(mode === 'client' && bookedSet.has(id)));
    if (!groupSeats.length) return;

    const allPicked = groupSeats.slice(0, maxSelectable).every(id => selectedSet.has(id));
    if (allPicked) {
      onChangeSeats(selectedSeatIds.filter(id => !groupSeats.includes(id)));
      return;
    }
    onChangeSeats(groupSeats.slice(0, maxSelectable));
  }

  function renderSeatButton(seatId: string, orientation: 'horizontal' | 'vertical' = 'horizontal') {
    const seat = SEAT_BY_ID.get(seatId);
    if (!seat) return null;

    const occupancy = occupancyBySeat[seatId] || [];
    const isSelected = selectedSet.has(seatId);
    const isBooked = mode === 'client' && bookedSet.has(seatId);
    const hasConfirmed = occupancy.some(o => o.status === 'confirmed');
    const hasPending = !hasConfirmed && occupancy.some(o => o.status === 'pending');

    let stateClass = styles.seatAvailable;
    if (isSelected) stateClass = styles.seatSelected;
    else if (isBooked) stateClass = styles.seatBooked;
    else if (mode === 'admin' && hasConfirmed) stateClass = styles.seatConfirmed;
    else if (mode === 'admin' && hasPending) stateClass = styles.seatPending;

    const firstGuest = occupancy[0];
    const ariaLabel =
      mode === 'client'
        ? `${seat.zone}, ${seat.shortLabel}, ${isBooked ? 'booked' : isSelected ? 'selected' : 'available'}`
        : `${seat.zone}, ${seat.shortLabel}${
            firstGuest ? `, ${firstGuest.name} at ${firstGuest.time} (${firstGuest.status})` : ', open'
          }`;

    return (
      <button
        key={seatId}
        type="button"
        disabled={disabled || isBooked}
        aria-pressed={isSelected}
        aria-label={ariaLabel}
        onClick={() => toggleSeat(seatId)}
        className={`${styles.seatBtn} ${
          orientation === 'vertical' ? styles.seatVertical : styles.seatHorizontal
        } ${stateClass}`}
      >
        <span className={styles.seatText}>
          {isSelected && <Check size={12} strokeWidth={2.5} aria-hidden="true" />}
          <span>{seat.shortLabel}</span>
        </span>
      </button>
    );
  }

  return (
    <div className={styles.wrapper} aria-label="Interactive seating floor plan">
      <div className={styles.topBar}>
        <div className={styles.legend}>
          <span>
            <i className={`${styles.swatch} ${styles.swatchAvailable}`} /> Available
          </span>
          <span>
            <i className={`${styles.swatch} ${styles.swatchSelected}`} /> Selected
          </span>
          {mode === 'client' ? (
            <span>
              <i className={`${styles.swatch} ${styles.swatchBooked}`} /> Booked
            </span>
          ) : (
            <>
              <span>
                <i className={`${styles.swatch} ${styles.swatchPending}`} /> Pending
              </span>
              <span>
                <i className={`${styles.swatch} ${styles.swatchConfirmed}`} /> Confirmed
              </span>
            </>
          )}
        </div>

        <div className={styles.viewToggle} role="group" aria-label="Floor plan view">
          <button type="button" aria-pressed={!tilt3d} onClick={() => setTilt3d(false)}>
            2D
          </button>
          <button type="button" aria-pressed={tilt3d} onClick={() => setTilt3d(true)}>
            3D
          </button>
        </div>
      </div>

      {assigningGuest && (
        <div className={styles.assignNote} role="status">
          Click individual seats below for <strong>{assigningGuest.name}</strong> ({assigningGuest.guests} guests), then
          save.
        </div>
      )}

      <div className={styles.stage}>
        <div className={`${styles.floor} ${tilt3d ? styles.floor3d : ''}`}>
          {/* Top Kitchen Block */}
          <div className={styles.kitchen} aria-hidden="true">
            <span>Kitchen</span>
          </div>

          {/* Lower Dining + L-Shaped Bar Area */}
          <div className={styles.mainFloor}>
            {/* Left Column: Table 1, Wood Divider, Table 2 */}
            <div className={styles.tablesColumn}>
              <div className={styles.tableUnit}>
                <div className={styles.seatRow}>
                  {renderSeatButton('T1-1')}
                  {renderSeatButton('T1-2')}
                </div>
                <button
                  type="button"
                  className={styles.tableSlab}
                  onClick={() => selectTableGroup('T1')}
                  disabled={disabled || (mode === 'admin' && !assigningGuest)}
                  title="Select seats at Table 1"
                >
                  Table 1
                </button>
                <div className={styles.seatRow}>
                  {renderSeatButton('T1-3')}
                  {renderSeatButton('T1-4')}
                </div>
              </div>

              <div className={styles.woodDivider} aria-hidden="true" />

              <div className={styles.tableUnit}>
                <div className={styles.seatRow}>
                  {renderSeatButton('T2-1')}
                  {renderSeatButton('T2-2')}
                </div>
                <button
                  type="button"
                  className={styles.tableSlab}
                  onClick={() => selectTableGroup('T2')}
                  disabled={disabled || (mode === 'admin' && !assigningGuest)}
                  title="Select seats at Table 2"
                >
                  Table 2
                </button>
                <div className={styles.seatRow}>
                  {renderSeatButton('T2-3')}
                  {renderSeatButton('T2-4')}
                </div>
              </div>
            </div>

            {/* Right Column: L-Shaped Bar Area + Individual Bar Seats */}
            <div className={styles.barColumn}>
              <div className={styles.barUpper}>
                <div className={styles.barVerticalSeats}>
                  {renderSeatButton('BAR-1', 'vertical')}
                  {renderSeatButton('BAR-2', 'vertical')}
                  {renderSeatButton('BAR-3', 'vertical')}
                </div>
                <div className={styles.barVerticalArm}>
                  <span>Bar Area</span>
                </div>
              </div>

              <div className={styles.barHorizontalArm} aria-hidden="true" />

              <div className={styles.barBottomSeats}>
                {renderSeatButton('BAR-4', 'horizontal')}
                {renderSeatButton('BAR-5', 'horizontal')}
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className={styles.footer}>
        {selectedSeatIds.length > 0 ? (
          <>
            <span>
              {mode === 'client'
                ? `${selectedSeatIds.length} of ${maxSelectable} ${maxSelectable === 1 ? 'seat' : 'seats'} selected: `
                : `${selectedSeatIds.length} ${selectedSeatIds.length === 1 ? 'seat' : 'seats'} selected: `}
              <strong>{formatSeatSelection(selectedSeatIds)}</strong>
            </span>
            {onChangeSeats && (
              <button type="button" className={styles.clearLink} onClick={() => onChangeSeats([])}>
                Clear seats
              </button>
            )}
          </>
        ) : (
          <span className={styles.footerHint}>
            {mode === 'client'
              ? `Click individual seats (up to ${maxSelectable}) or leave unselected for best available.`
              : 'Click any occupied seat to inspect its booking, or use "Pick Seats on Map" on a reservation card.'}
          </span>
        )}
      </div>
    </div>
  );
}
