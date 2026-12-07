import { z } from 'zod';
import { isReservationDate } from './reservation-dates';
import { isValidSeatId, isValidTableId, normalizeSeatIds } from './floor-plan';

export const menuSchema = z.object({
  name: z.string().trim().min(2).max(160),
  description: z.string().trim().max(2000),
  category: z.string().trim().min(2).max(80),
  kind: z.enum(['food', 'drink']),
  price: z.number().min(0).max(9999).nullable(),
  price_note: z.string().max(200),
  image_id: z.string().max(150).nullable(),
  available: z.boolean(),
  featured: z.boolean(),
  sort_order: z.number().int().min(0).max(10000),
});

export const reservationSchema = z
  .object({
    name: z.string().trim().min(2).max(100),
    email: z.email().max(200),
    phone: z.string().trim().min(7).max(25).regex(/^[+\d\s()\-]+$/),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
    guests: z
      .number()
      .int()
      .min(1)
      .max(50, 'Online bookings support up to 50 guests. For larger groups, please call (613) 761-1616.'),
    notes: z.string().trim().max(1000).default(''),
    table_id: z
      .string()
      .trim()
      .max(32)
      .nullable()
      .optional()
      .transform(value => (value && value.length > 0 ? value : null))
      .refine(value => value === null || isValidTableId(value), {
        message: 'Choose a valid dining room table.',
      }),
    seat_ids: z
      .array(z.string().trim().min(2).max(16))
      .max(13, 'Select up to 13 seats.')
      .optional()
      .default([])
      .refine(ids => ids.every(id => isValidSeatId(id)), {
        message: 'Choose valid seats from the floor plan.',
      })
      .transform(ids => normalizeSeatIds(ids)),
    website: z.string().max(0).optional(),
  })
  .refine(value => isReservationDate(value.date), {
    message: 'Choose a valid date within the next six months.',
  });

export const reservationStatusSchema = z
  .object({
    id: z.uuid(),
    status: z.enum(['pending', 'confirmed', 'cancelled', 'completed']),
    cancellation_note: z
      .string()
      .trim()
      .max(1000, 'Cancellation notes must be 1,000 characters or fewer.')
      .optional(),
  })
  .refine(value => value.status !== 'cancelled' || Boolean(value.cancellation_note), {
    message: 'Add a cancellation note so the guest knows why their table was cancelled.',
    path: ['cancellation_note'],
  });

export const reservationTableSchema = z.object({
  id: z.uuid(),
  seat_ids: z
    .array(z.string().trim().min(2).max(16))
    .max(13, 'Select up to 13 seats.')
    .refine(ids => ids.every(id => isValidSeatId(id)), {
      message: 'Choose valid seats from the floor plan.',
    })
    .transform(ids => normalizeSeatIds(ids)),
});
