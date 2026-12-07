import { getBookedTablesForSlot } from '@/lib/reservations';
import { isCalendarDate } from '@/lib/reservation-dates';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const timePattern = /^([01]\d|2[0-3]):[0-5]\d$/;

export async function GET(request: Request) {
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

    const bookedTableIds = await getBookedTablesForSlot(date, timeRaw || undefined);
    return Response.json(
      { date, time: timeRaw || null, bookedTableIds },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch {
    return Response.json(
      { error: 'Unable to check table availability right now.' },
      { status: 503, headers: { 'Cache-Control': 'no-store' } },
    );
  }
}
