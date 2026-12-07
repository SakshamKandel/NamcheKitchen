export type TableZone = 'Window Booths' | 'Main Dining' | 'Namche Bar';
export type TableShape = 'booth' | 'round' | 'rect' | 'bar';

export type FloorPlanTable = {
  id: string;
  label: string;
  shortLabel: string;
  zone: TableZone;
  shape: TableShape;
  minGuests: number;
  capacity: number;
  /** Position inside the 1000x660 architectural floor plan coordinate system */
  x: number;
  y: number;
  width: number;
  height: number;
  seats: number;
};

export const TABLE_OVERLAP_MINUTES = 90;

export const FLOOR_PLAN_TABLES: FloorPlanTable[] = [
  // Left wall — Wellington St. W Window Booths
  {
    id: 'B1',
    label: 'Window Booth 1',
    shortLabel: 'B1',
    zone: 'Window Booths',
    shape: 'booth',
    minGuests: 1,
    capacity: 4,
    x: 42,
    y: 120,
    width: 148,
    height: 92,
    seats: 4,
  },
  {
    id: 'B2',
    label: 'Window Booth 2',
    shortLabel: 'B2',
    zone: 'Window Booths',
    shape: 'booth',
    minGuests: 1,
    capacity: 4,
    x: 42,
    y: 238,
    width: 148,
    height: 92,
    seats: 4,
  },
  {
    id: 'B3',
    label: 'Window Booth 3',
    shortLabel: 'B3',
    zone: 'Window Booths',
    shape: 'booth',
    minGuests: 1,
    capacity: 4,
    x: 42,
    y: 356,
    width: 148,
    height: 92,
    seats: 4,
  },
  {
    id: 'B4',
    label: 'Family Booth 4',
    shortLabel: 'B4',
    zone: 'Window Booths',
    shape: 'booth',
    minGuests: 2,
    capacity: 6,
    x: 42,
    y: 474,
    width: 162,
    height: 108,
    seats: 6,
  },

  // Center — Main Dining Room
  {
    id: 'T1',
    label: 'Bistro Table 1',
    shortLabel: 'T1',
    zone: 'Main Dining',
    shape: 'round',
    minGuests: 1,
    capacity: 2,
    x: 274,
    y: 146,
    width: 96,
    height: 96,
    seats: 2,
  },
  {
    id: 'T2',
    label: 'Bistro Table 2',
    shortLabel: 'T2',
    zone: 'Main Dining',
    shape: 'round',
    minGuests: 1,
    capacity: 2,
    x: 438,
    y: 146,
    width: 96,
    height: 96,
    seats: 2,
  },
  {
    id: 'T3',
    label: 'Dining Table 3',
    shortLabel: 'T3',
    zone: 'Main Dining',
    shape: 'rect',
    minGuests: 2,
    capacity: 4,
    x: 262,
    y: 294,
    width: 122,
    height: 92,
    seats: 4,
  },
  {
    id: 'T4',
    label: 'Dining Table 4',
    shortLabel: 'T4',
    zone: 'Main Dining',
    shape: 'rect',
    minGuests: 2,
    capacity: 4,
    x: 428,
    y: 294,
    width: 122,
    height: 92,
    seats: 4,
  },
  {
    id: 'T5',
    label: 'Group Table 5',
    shortLabel: 'T5',
    zone: 'Main Dining',
    shape: 'rect',
    minGuests: 3,
    capacity: 6,
    x: 256,
    y: 446,
    width: 152,
    height: 106,
    seats: 6,
  },
  {
    id: 'T6',
    label: 'Celebration Table 6',
    shortLabel: 'T6',
    zone: 'Main Dining',
    shape: 'rect',
    minGuests: 5,
    capacity: 10,
    x: 442,
    y: 440,
    width: 184,
    height: 118,
    seats: 8,
  },

  // Right — Namche Bar Counter (facing the wooden slatted bar)
  {
    id: 'BAR-1',
    label: 'Bar Counter Seats 1–2',
    shortLabel: 'BAR 1–2',
    zone: 'Namche Bar',
    shape: 'bar',
    minGuests: 1,
    capacity: 2,
    x: 676,
    y: 176,
    width: 110,
    height: 110,
    seats: 2,
  },
  {
    id: 'BAR-2',
    label: 'Bar Counter Seats 3–4',
    shortLabel: 'BAR 3–4',
    zone: 'Namche Bar',
    shape: 'bar',
    minGuests: 1,
    capacity: 2,
    x: 676,
    y: 308,
    width: 110,
    height: 110,
    seats: 2,
  },
  {
    id: 'BAR-3',
    label: 'Bar Lounge Seats 5–7',
    shortLabel: 'BAR 5–7',
    zone: 'Namche Bar',
    shape: 'bar',
    minGuests: 1,
    capacity: 3,
    x: 676,
    y: 442,
    width: 132,
    height: 108,
    seats: 3,
  },
];

export const TABLE_BY_ID = new Map(FLOOR_PLAN_TABLES.map(table => [table.id, table]));

export function isValidTableId(id: string | null | undefined): boolean {
  if (!id) return false;
  return TABLE_BY_ID.has(id);
}

export function getTableLabel(id: string | null | undefined): string {
  if (!id) return 'Best available';
  const table = TABLE_BY_ID.get(id);
  return table ? `${table.label} (${table.id})` : id;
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
