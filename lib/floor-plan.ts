export type SeatGroupId = 'T1' | 'T2' | 'BAR';
export type SeatZone = 'Table 1' | 'Table 2' | 'Bar Area';

export type FloorPlanSeat = {
  id: string;
  group: SeatGroupId;
  zone: SeatZone;
  seatNumber: number;
  label: string;
  shortLabel: string;
};

export const TABLE_OVERLAP_MINUTES = 90;

export const SEAT_GROUPS: Record<SeatGroupId, { id: SeatGroupId; zone: SeatZone; seatIds: string[] }> = {
  T1: {
    id: 'T1',
    zone: 'Table 1',
    seatIds: ['T1-1', 'T1-2', 'T1-3', 'T1-4'],
  },
  T2: {
    id: 'T2',
    zone: 'Table 2',
    seatIds: ['T2-1', 'T2-2', 'T2-3', 'T2-4'],
  },
  BAR: {
    id: 'BAR',
    zone: 'Bar Area',
    seatIds: ['BAR-1', 'BAR-2', 'BAR-3', 'BAR-4', 'BAR-5'],
  },
};

export const FLOOR_PLAN_SEATS: FloorPlanSeat[] = [
  // Table 1 (4 seats: 2 above, 2 below)
  { id: 'T1-1', group: 'T1', zone: 'Table 1', seatNumber: 1, label: 'Table 1 · Seat 1', shortLabel: 'Seat 1' },
  { id: 'T1-2', group: 'T1', zone: 'Table 1', seatNumber: 2, label: 'Table 1 · Seat 2', shortLabel: 'Seat 2' },
  { id: 'T1-3', group: 'T1', zone: 'Table 1', seatNumber: 3, label: 'Table 1 · Seat 3', shortLabel: 'Seat 3' },
  { id: 'T1-4', group: 'T1', zone: 'Table 1', seatNumber: 4, label: 'Table 1 · Seat 4', shortLabel: 'Seat 4' },

  // Table 2 (4 seats: 2 above, 2 below)
  { id: 'T2-1', group: 'T2', zone: 'Table 2', seatNumber: 1, label: 'Table 2 · Seat 1', shortLabel: 'Seat 1' },
  { id: 'T2-2', group: 'T2', zone: 'Table 2', seatNumber: 2, label: 'Table 2 · Seat 2', shortLabel: 'Seat 2' },
  { id: 'T2-3', group: 'T2', zone: 'Table 2', seatNumber: 3, label: 'Table 2 · Seat 3', shortLabel: 'Seat 3' },
  { id: 'T2-4', group: 'T2', zone: 'Table 2', seatNumber: 4, label: 'Table 2 · Seat 4', shortLabel: 'Seat 4' },

  // L-shaped Bar Area (3 vertical on left, 2 horizontal below)
  { id: 'BAR-1', group: 'BAR', zone: 'Bar Area', seatNumber: 1, label: 'Bar Area · Seat 1', shortLabel: 'Seat 1' },
  { id: 'BAR-2', group: 'BAR', zone: 'Bar Area', seatNumber: 2, label: 'Bar Area · Seat 2', shortLabel: 'Seat 2' },
  { id: 'BAR-3', group: 'BAR', zone: 'Bar Area', seatNumber: 3, label: 'Bar Area · Seat 3', shortLabel: 'Seat 3' },
  { id: 'BAR-4', group: 'BAR', zone: 'Bar Area', seatNumber: 4, label: 'Bar Area · Seat 4', shortLabel: 'Seat 4' },
  { id: 'BAR-5', group: 'BAR', zone: 'Bar Area', seatNumber: 5, label: 'Bar Area · Seat 5', shortLabel: 'Seat 5' },
];

export const SEAT_BY_ID = new Map(FLOOR_PLAN_SEATS.map(seat => [seat.id, seat]));
const SEAT_ORDER = new Map(FLOOR_PLAN_SEATS.map((seat, idx) => [seat.id, idx]));

export function isValidSeatId(id: string | null | undefined): boolean {
  if (!id) return false;
  return SEAT_BY_ID.has(id);
}

export function normalizeSeatIds(ids: string[] | null | undefined): string[] {
  if (!Array.isArray(ids)) return [];
  const valid = [...new Set(ids.map(id => id.trim()).filter(id => SEAT_BY_ID.has(id)))];
  return valid.sort((a, b) => (SEAT_ORDER.get(a) ?? 999) - (SEAT_ORDER.get(b) ?? 999));
}

export function summarizeTableGroup(seatIds: string[]): string | null {
  const normalized = normalizeSeatIds(seatIds);
  if (!normalized.length) return null;
  const groups = new Set(normalized.map(id => SEAT_BY_ID.get(id)!.group));
  if (groups.size === 1) return [...groups][0];
  return 'MIXED';
}

export function formatSeatSelection(
  seatIds: string[] | null | undefined,
  legacyTableId?: string | null,
): string {
  const normalized = normalizeSeatIds(seatIds);
  if (!normalized.length) {
    if (legacyTableId) return getTableLabel(legacyTableId);
    return 'Best available';
  }
  const byZone = new Map<SeatZone, string[]>();
  for (const id of normalized) {
    const seat = SEAT_BY_ID.get(id)!;
    if (!byZone.has(seat.zone)) byZone.set(seat.zone, []);
    byZone.get(seat.zone)!.push(seat.shortLabel);
  }
  return [...byZone.entries()]
    .map(([zone, labels]) => `${zone} (${labels.join(', ')})`)
    .join(' · ');
}

export function isValidTableId(id: string | null | undefined): boolean {
  if (!id) return false;
  return id === 'T1' || id === 'T2' || id === 'BAR' || id === 'MIXED' || SEAT_BY_ID.has(id);
}

export function getTableLabel(id: string | null | undefined): string {
  if (!id) return 'Best available';
  if (id === 'T1') return 'Table 1';
  if (id === 'T2') return 'Table 2';
  if (id === 'BAR') return 'Bar Area';
  if (id === 'MIXED') return 'Multiple areas';
  const seat = SEAT_BY_ID.get(id);
  return seat ? seat.label : id;
}

export function parseTimeToMinutes(time: string): number | null {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(time.trim());
  if (!match) return null;
  return Number(match[1]) * 60 + Number(match[2]);
}

export function timesOverlap(timeA: string, timeB: string, windowMinutes = TABLE_OVERLAP_MINUTES): boolean {
  const minA = parseTimeToMinutes(timeA);
  const minB = parseTimeToMinutes(timeB);
  if (minA === null || minB === null) return false;
  return Math.abs(minA - minB) < windowMinutes;
}
