import { sameOrigin, signOut } from '@/lib/auth';

export async function POST(request: Request) {
  if (!sameOrigin(request)) return new Response(null, { status: 403 });
  await signOut();
  return Response.json({ ok: true });
}
