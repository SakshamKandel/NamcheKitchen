import { FLOOR_PLAN_ENABLED, RESERVATIONS_ENABLED } from '@/lib/features';
import { getBookedSeatsForSlot } from '@/lib/reservations';
import { isCalendarDate } from '@/lib/reservation-dates';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const timePattern = /^([01]\d|2[0-3]):[0-5]\d$/;

export async function GET(request: Request) {
  if (!RESERVATIONS_ENABLED || !FLOOR_PLAN_ENABLED) {
    return Response.json(
      { error: 'Interactive seat selection is currently unavailable.' },
      { status: 503, headers: { 'Cache-Control': 'no-store' } },
    );
  }
  try {
    const { searchParams } = new URL(request.url);
    const date = (searchParams.get('date') || '').trim();
    const timeRaw = (searchParams.get('time') || '').trim();

    if (!isCalendarDate(date)) {
      return Response.json({ error: 'Provide a valid YYYY-MM-DD date.' }, { status: 400 });
    }
    if (timeRaw && !timePattern.test(timeRaw)) {
      return Response.json({ error: 'Provide time in HH:MM format.' }, { status: 400 });
    }

    const bookedSeatIds = await getBookedSeatsForSlot(date, timeRaw || undefined);
    return Response.json(
      { date, time: timeRaw || null, bookedSeatIds },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch {
    return Response.json(
      { error: 'Unable to check seat availability right now.' },
      { status: 503, headers: { 'Cache-Control': 'no-store' } },
    );
  }
}
