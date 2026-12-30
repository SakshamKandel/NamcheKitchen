import { changePassword, sameOrigin, session, rateLimit } from '@/lib/auth';

export async function POST(request: Request) {
  try {
    if (!sameOrigin(request)) return new Response(null, { status: 401 });
    const admin = await session();
    if (!admin) return new Response(null, { status: 401 });
    if (!await rateLimit('password:' + admin.id, 5, 15)) {
      return Response.json({ error: 'Try again in 15 minutes.' }, { status: 429 });
    }
    const { current, password } = await request.json();
    if (typeof current !== 'string' || current.length > 200 || typeof password !== 'string' || password.length < 12 || password.length > 128) {
      return Response.json({ error: 'Use a new password between 12 and 128 characters.' }, { status: 400 });
    }
    if (!await changePassword(admin, current, password)) {
      return Response.json({ error: 'Current password is incorrect.' }, { status: 400 });
    }
    return Response.json({ ok: true });
  } catch {
    return Response.json({ error: 'Could not change password.' }, { status: 500 });
  }
}
