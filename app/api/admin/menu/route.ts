import { sql } from '@/lib/db';
import { session,sameOrigin } from '@/lib/auth';
import { menuSchema } from '@/lib/validation';
import { randomUUID } from 'node:crypto';
export async function POST(request:Request){try{if(!sameOrigin(request)||!await session())return new Response(null,{status:401});const body=await request.json();const parsed=menuSchema.safeParse(body);if(!parsed.success)return Response.json({error:parsed.error.issues[0].message},{status:400});const data=parsed.data;const id=typeof body.id==='string'?body.id:randomUUID();if (process.env.BOOKING_MYSQL_URL) {
  const catalog = await import('@/lib/mysql-menu');
  if (!id.trim() || id.length>150) return Response.json({error:'Select a valid menu item.'},{status:400});
  if (data.image_id && !await catalog.imageExists(data.image_id)) return Response.json({error:'Select an existing image.'},{status:400});
  await catalog.saveItem({id,...data});
  return Response.json({ok:true,id});
}
if(data.image_id){const image=await sql`select id from namche.images where id=${data.image_id}`;if(!image.length)return Response.json({error:'Select an existing image.'},{status:400});}await sql`insert into namche.menu_items ${sql({id,...data})} on conflict(id) do update set ${sql({...data,updated_at:new Date()})}`;return Response.json({ok:true,id});}catch{return Response.json({error:'Unable to save this item. Please try again.'},{status:500});}}

export async function DELETE(request: Request) {
  try {
    if (!sameOrigin(request) || !await session()) return new Response(null, { status: 401 });
    const body = await request.json().catch(() => null);
    const id = typeof body?.id === 'string' ? body.id.trim() : '';
    if (!id || id.length > 150) return Response.json({ error: 'Select a valid menu item.' }, { status: 400 });
    const deleted = process.env.BOOKING_MYSQL_URL
      ? await (await import('@/lib/mysql-menu')).deleteItem(id)
      : (await sql`delete from namche.menu_items where id=${id} returning id`).length;
    if (!deleted) return Response.json({ error: 'This menu item no longer exists.' }, { status: 404 });
    return Response.json({ ok: true, id });
  } catch {
    return Response.json({ error: 'Unable to remove this item. Please try again.' }, { status: 500 });
  }
}
