import { session, sameOrigin } from '@/lib/auth';
import { mysqlDatabase, useMySQL } from '@/lib/booking-mysql';
import { sql } from '@/lib/db';
import baseline from '@/lib/source-menu.json';
import { snapshot, migrate } from '@/scripts/transfer-neon.mjs';

export const runtime = 'nodejs';

export async function POST(request: Request) {
  if (!useMySQL || !sameOrigin(request) || (await session())?.id !== 'owner') {
    return new Response(null,{status:403});
  }
  const action = request.headers.get('X-Transfer');
  if (action !== 'preview' && action !== 'commit' && action !== 'verify') return new Response(null,{status:400});
  try {
    const db = await mysqlDatabase();
    if (action === 'verify') {
      const [result] = await db.query('SELECT report,completed_at FROM neon_transfer WHERE id=1');
      return Response.json(result);
    }
    const source=await snapshot(sql,action==='commit');
    if (source.reservations.length<118 || source.menu_items.length<81 || source.images.length<150) {
      return Response.json({error:'incomplete source'},{status:409});
    }
    return Response.json(await migrate(db,source,baseline,action==='commit'));
  } catch (e) {
    const {code,message} = e as Error & {code?:string};
    return Response.json({error: /^[a-zA-Z0-9_]+$/.test(code||message) ? code||message : 'transfer_failed'},{status:503});
  }
}
