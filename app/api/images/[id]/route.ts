import { sql } from '@/lib/db';

// Staff uploads get unique IDs. Keep a bounded cache between visitors on this server.
type Photo = { data: Uint8Array; mime: string; expires: number };
const cache = new Map<string, Photo>();
const maxBytes = 16 * 1024 * 1024;
let bytes = 0;

function evict(id: string, photo: Photo) {
  cache.delete(id);
  bytes -= photo.data.byteLength;
}

async function getPhoto(id: string) {
  const cached = cache.get(id);
  if (cached && cached.expires > Date.now()) return cached;

  const row = process.env.BOOKING_MYSQL_URL
    ? await (await import('@/lib/mysql-menu')).photo(id)
    : (await sql`select mime,data from namche.images where id=${id}`)[0];
  if (!row) return null;
  const photo: Photo = { mime: row.mime, data: row.data, expires: Date.now() + 86_400_000 };
  const previous = cache.get(id);
  if (previous) evict(id, previous);
  if (photo.data.byteLength <= maxBytes) {
    for (const [key, entry] of cache) {
      if (bytes + photo.data.byteLength <= maxBytes) break;
      evict(key, entry);
    }
    cache.set(id, photo);
    bytes += photo.data.byteLength;
  }
  return photo;
}

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  try {
    const photo = await getPhoto(id);
    if (!photo) return new Response('Not found', { status: 404 });
    return new Response(new Uint8Array(photo.data), {
      headers: {
        'Content-Type': photo.mime,
        'Cache-Control': 'public, max-age=86400, immutable',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch {
    return new Response('Image temporarily unavailable', { status: 503, headers: { 'Cache-Control': 'no-store' } });
  }
}
