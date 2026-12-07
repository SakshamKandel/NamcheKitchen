'use client';

import { useState } from 'react';
import { Box, LayoutGrid, RotateCcw, RotateCw, Rotate3D, Sparkles, Users } from 'lucide-react';
import {
  FLOOR_PLAN_TABLES,
  TABLE_BY_ID,
  type FloorPlanTable,
} from '@/lib/floor-plan';
import styles from './FloorPlan3D.module.css';

export type FloorPlanOccupancy = {
  id: string;
  name: string;
  time: string;
  guests: number;
  status: string;
};

type FloorPlan3DProps = {
  mode: 'client' | 'admin';
  guests?: number;
  selectedTableId?: string | null;
  bookedTableIds?: string[];
  occupancyByTable?: Record<string, FloorPlanOccupancy[]>;
  assigningGuest?: { id: string; name: string; guests: number } | null;
  onSelectTable?: (tableId: string | null) => void;
  disabled?: boolean;
};

function renderSeats(table: FloorPlanTable, litSeats: number) {
  if (table.shape === 'booth') {
    const half = Math.ceil(table.seats / 2);
    return (
      <>
        <span className={`${styles.boothBench} ${styles.boothTop}`} aria-hidden="true">
          {Array.from({ length: half }, (_, idx) => (
            <i key={`t-${idx}`} className={idx < litSeats ? styles.seatLit : undefined} />
          ))}
        </span>
        <span className={`${styles.boothBench} ${styles.boothBottom}`} aria-hidden="true">
          {Array.from({ length: table.seats - half }, (_, idx) => (
            <i key={`b-${idx}`} className={half + idx < litSeats ? styles.seatLit : undefined} />
          ))}
        </span>
      </>
    );
  }

  if (table.shape === 'bar') {
    return (
      <span className={styles.barStools} aria-hidden="true">
        {Array.from({ length: table.seats }, (_, idx) => (
          <i key={idx} className={`${styles.stool} ${idx < litSeats ? styles.seatLit : ''}`} />
        ))}
      </span>
    );
  }

  const topCount = Math.ceil(table.seats / 2);
  const bottomCount = table.seats - topCount;
  return (
    <>
      <span className={`${styles.chairRow} ${styles.chairTop}`} aria-hidden="true">
        {Array.from({ length: topCount }, (_, idx) => (
          <i key={`ct-${idx}`} className={idx < litSeats ? styles.seatLit : undefined} />
        ))}
      </span>
      <span className={`${styles.chairRow} ${styles.chairBottom}`} aria-hidden="true">
        {Array.from({ length: bottomCount }, (_, idx) => (
          <i key={`cb-${idx}`} className={topCount + idx < litSeats ? styles.seatLit : undefined} />
        ))}
      </span>
    </>
  );
}

export default function FloorPlan3D({
  mode,
  guests = 2,
  selectedTableId = null,
  bookedTableIds = [],
  occupancyByTable = {},
  assigningGuest = null,
  onSelectTable,
  disabled = false,
}: FloorPlan3DProps) {
  const [viewMode, setViewMode] = useState<'3d' | 'top'>('3d');
  const [rotation, setRotation] = useState(-10);
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  const bookedSet = new Set(bookedTableIds);
  const activeId = hoveredId || selectedTableId;
  const activeTable = activeId ? TABLE_BY_ID.get(activeId) || null : null;
  const selectedTable = selectedTableId ? TABLE_BY_ID.get(selectedTableId) || null : null;

  const activeOccupancy = activeId ? occupancyByTable[activeId] || [] : [];

  return (
    <div className={styles.wrapper} aria-label="Interactive 3D restaurant table map">
      <div className={styles.toolbar}>
        <div className={styles.viewTabs} role="group" aria-label="Floor plan view angle">
          <button
            type="button"
            className={styles.viewBtn}
            aria-pressed={viewMode === '3d'}
            onClick={() => setViewMode('3d')}
          >
            <Box size={15} aria-hidden="true" />
            3D View
          </button>
          <button
            type="button"
            className={styles.viewBtn}
            aria-pressed={viewMode === 'top'}
            onClick={() => setViewMode('top')}
          >
            <LayoutGrid size={15} aria-hidden="true" />
            Top View
          </button>
        </div>

        {viewMode === '3d' && (
          <div className={styles.rotateGroup} role="group" aria-label="Rotate 3D dining room">
            <button
              type="button"
              className={styles.iconBtn}
              onClick={() => setRotation(r => Math.max(-35, r - 12))}
              aria-label="Rotate floor plan left"
              title="Rotate left"
            >
              <RotateCcw size={15} aria-hidden="true" />
            </button>
            <button
              type="button"
              className={styles.iconBtn}
              onClick={() => setRotation(-10)}
              aria-label="Reset 3D angle"
              title="Reset angle"
            >
              <Rotate3D size={15} aria-hidden="true" />
            </button>
            <button
              type="button"
              className={styles.iconBtn}
              onClick={() => setRotation(r => Math.min(35, r + 12))}
              aria-label="Rotate floor plan right"
              title="Rotate right"
            >
              <RotateCw size={15} aria-hidden="true" />
            </button>
          </div>
        )}

        <div className={styles.legend}>
          <span>
            <i className={`${styles.dot} ${styles.dotAvailable}`} /> Available
          </span>
          <span>
            <i className={`${styles.dot} ${styles.dotSelected}`} /> Selected
          </span>
          {mode === 'client' ? (
            <span>
              <i className={`${styles.dot} ${styles.dotBooked}`} /> Booked
            </span>
          ) : (
            <>
              <span>
                <i className={`${styles.dot} ${styles.dotPending}`} /> Pending
              </span>
              <span>
                <i className={`${styles.dot} ${styles.dotConfirmed}`} /> Confirmed
              </span>
            </>
          )}
        </div>
      </div>

      {assigningGuest && (
        <div className={styles.assignBanner} role="status">
          <Sparkles size={16} aria-hidden="true" />
          <span>
            Click any open table in 3D to seat <strong>{assigningGuest.name}</strong> ({assigningGuest.guests} guests).
          </span>
        </div>
      )}

      <div className={styles.stageViewport}>
        <div className={styles.perspective}>
          <div
            className={`${styles.room} ${viewMode === 'top' ? styles.roomTop : styles.room3d}`}
            style={
              viewMode === '3d'
                ? { transform: `rotateX(48deg) rotateZ(${rotation}deg)` }
                : { transform: 'rotateX(0deg) rotateZ(0deg)' }
            }
          >
            {/* Architectural landmarks */}
            <div className={styles.windowWall} aria-hidden="true">
              <span>WELLINGTON ST. W WINDOWS</span>
            </div>
            <div className={styles.kitchenZone} aria-hidden="true">
              <span>OPEN KITCHEN</span>
            </div>
            <div className={styles.barSignWall} aria-hidden="true">
              <span className={styles.miniNeon}>NAMCHE BAR · LICENSED</span>
            </div>
            <div className={styles.barCounterL} aria-hidden="true" />
            <div className={styles.entranceZone} aria-hidden="true">
              <span>MAIN ENTRANCE</span>
            </div>

            <div className={styles.zoneLabelLeft} aria-hidden="true">
              WINDOW BOOTHS
            </div>
            <div className={styles.zoneLabelCenter} aria-hidden="true">
              MAIN DINING
            </div>
            <div className={styles.zoneLabelRight} aria-hidden="true">
              NAMCHE BAR
            </div>

            {/* Interactive 3D Tables */}
            {FLOOR_PLAN_TABLES.map(table => {
              const occupancy = occupancyByTable[table.id] || [];
              const isBooked = mode === 'client' && bookedSet.has(table.id);
              const tooSmall = mode === 'client' && guests > table.capacity;
              const isSelected = selectedTableId === table.id;
              const hasConfirmed = occupancy.some(o => o.status === 'confirmed');
              const hasPending = !hasConfirmed && occupancy.some(o => o.status === 'pending');
              const isBlocked = disabled || isBooked || tooSmall;
              const litSeats = isSelected
                ? Math.min(table.seats, assigningGuest ? assigningGuest.guests : guests)
                : 0;

              let stateClass = styles.stateAvailable;
              if (isSelected) stateClass = styles.stateSelected;
              else if (isBooked) stateClass = styles.stateBooked;
              else if (tooSmall) stateClass = styles.stateTooSmall;
              else if (mode === 'admin' && hasConfirmed) stateClass = styles.stateConfirmed;
              else if (mode === 'admin' && hasPending) stateClass = styles.statePending;

              const shapeClass =
                table.shape === 'round'
                  ? styles.shapeRound
                  : table.shape === 'booth'
                    ? styles.shapeBooth
                    : table.shape === 'bar'
                      ? styles.shapeBar
                      : styles.shapeRect;

              const firstGuest = occupancy[0];
              const ariaLabel =
                mode === 'client'
                  ? `${table.label}, ${table.zone}, seats up to ${table.capacity} guests, ${
                      isBooked ? 'already booked' : tooSmall ? 'too small for party size' : isSelected ? 'selected' : 'available'
                    }`
                  : `${table.label}, ${table.zone}, seats ${table.capacity}${
                      firstGuest ? `, assigned to ${firstGuest.name} at ${firstGuest.time} (${firstGuest.status})` : ', open'
                    }`;

              return (
                <button
                  key={table.id}
                  type="button"
                  disabled={isBlocked}
                  aria-pressed={isSelected}
                  aria-label={ariaLabel}
                  onMouseEnter={() => setHoveredId(table.id)}
                  onMouseLeave={() => setHoveredId(curr => (curr === table.id ? null : curr))}
                  onFocus={() => setHoveredId(table.id)}
                  onBlur={() => setHoveredId(curr => (curr === table.id ? null : curr))}
                  onClick={() => {
                    if (isBlocked || !onSelectTable) return;
                    if (mode === 'client') {
                      onSelectTable(isSelected ? null : table.id);
                    } else {
                      onSelectTable(table.id);
                    }
                  }}
                  className={`${styles.tableBtn} ${shapeClass} ${stateClass} ${
                    assigningGuest && !occupancy.length ? styles.assignTarget : ''
                  }`}
                  style={{
                    left: `${(table.x / 1000) * 100}%`,
                    top: `${(table.y / 660) * 100}%`,
                    width: `${(table.width / 1000) * 100}%`,
                    height: `${(table.height / 660) * 100}%`,
                  }}
                >
                  {renderSeats(table, litSeats)}
                  <span className={styles.tableTop}>
                    <strong className={styles.tableCode}>{table.shortLabel}</strong>
                    <span className={styles.tableCap}>
                      {mode === 'admin' && firstGuest
                        ? `${firstGuest.name.split(' ')[0]} · ${firstGuest.time}`
                        : isBooked
                          ? 'Booked'
                          : tooSmall
                            ? `Max ${table.capacity}`
                            : `${table.capacity}p`}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Live readout bar */}
      <div className={styles.readout}>
        {activeTable ? (
          <div className={styles.readoutMain}>
            <div>
              <strong>
                {activeTable.label} ({activeTable.id})
              </strong>
              <span>
                {activeTable.zone} · Seats {activeTable.minGuests}–{activeTable.capacity} guests
              </span>
              {mode === 'admin' && activeOccupancy.length > 0 && (
                <span className={styles.occupancyReadout}>
                  {activeOccupancy
                    .map(o => `${o.name} (${o.guests}p · ${o.time} · ${o.status})`)
                    .join(' | ')}
                </span>
              )}
            </div>
            {mode === 'client' && selectedTable && (
              <button
                type="button"
                className={styles.clearBtn}
                onClick={() => onSelectTable?.(null)}
              >
                Use best available instead
              </button>
            )}
          </div>
        ) : (
          <div className={styles.readoutMain}>
            <span className={styles.hint}>
              <Users size={15} aria-hidden="true" />
              {mode === 'client'
                ? 'Click any booth, dining table, or Namche Bar seat above — or leave unselected for best available.'
                : 'Click any table to inspect bookings, or select "Pick on 3D Map" on a reservation card.'}
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
