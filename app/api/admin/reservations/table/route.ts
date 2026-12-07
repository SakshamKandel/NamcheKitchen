import { session, sameOrigin } from '@/lib/auth';
import { FLOOR_PLAN_ENABLED } from '@/lib/features';
import { reservationTableSchema } from '@/lib/validation';
import { assignReservationTable } from '@/lib/reservations';

export const runtime = 'nodejs';

export async function PATCH(request: Request) {
  try {
    if (!sameOrigin(request) || !(await session())) {
      return new Response(null, { status: 401 });
    }
    if (!FLOOR_PLAN_ENABLED) {
      return Response.json(
        { error: 'Interactive seat assignment is currently unavailable.' },
        { status: 503 },
      );
    }
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return Response.json({ error: 'Invalid request.' }, { status: 400 });
    }
    const parsed = reservationTableSchema.safeParse(body);
    if (!parsed.success) {
      return Response.json(
        { error: parsed.error.issues[0]?.message || 'Invalid seat assignment.' },
        { status: 400 },
      );
    }

    const result = await assignReservationTable(parsed.data.id, parsed.data.seat_ids);
    if (result.status === 404) {
      return Response.json({ error: 'Reservation not found.' }, { status: 404 });
    }
    if (result.status === 409) {
      return Response.json(
        {
          error: `One or more selected seats are already assigned to ${result.conflictName} around this time.`,
        },
        { status: 409 },
      );
    }
    return Response.json({ ok: true, reservation: result.reservation });
  } catch {
    return Response.json({ error: 'Unable to assign seats.' }, { status: 500 });
  }
}
