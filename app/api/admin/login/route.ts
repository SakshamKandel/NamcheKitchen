import { digest, rateLimit, sameOrigin, signIn } from '@/lib/auth';

export async function POST(request: Request) {
  try {
    if (!sameOrigin(request)) return Response.json({ error: 'Invalid request origin.' }, { status: 403 });
    const { username, password } = await request.json();
    if (typeof username !== 'string' || typeof password !== 'string' || password.length > 200 || username.length > 100) {
      return Response.json({ error: 'Invalid credentials.' }, { status: 400 });
    }
    if (!await rateLimit('login:' + digest(username.toLowerCase().trim()), 10, 15)) {
      return Response.json({ error: 'Too many attempts. Try again in 15 minutes.' }, { status: 429 });
    }
    if (!await signIn(username, password)) {
      return Response.json({ error: 'Incorrect username or password.' }, { status: 401 });
    }
    return Response.json({ ok: true });
  } catch {
    return Response.json({ error: 'Sign-in is temporarily unavailable.' }, { status: 503 });
  }
}
