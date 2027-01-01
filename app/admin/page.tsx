import { useMySQL, historyPending, hasBookingHistory } from '@/lib/booking-mysql';
import { mysqlReservations } from '@/lib/mysql-reservations';
import { session } from '@/lib/auth';
import { sql, type MenuItem } from '@/lib/db';
import AdminLogin from '@/components/AdminLogin';
import AdminDashboard from '@/components/AdminDashboard';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Staff Administration', robots: { index: false, follow: false } };

async function loadMenu() {
  if (useMySQL) {
    const catalog = await import('@/lib/mysql-menu');
    const [items,images] = await Promise.all([catalog.menuItems(), catalog.imageIds()]);
    return {items,images};
  }
  const [items, images] = await Promise.all([
    sql<MenuItem[]>`select * from namche.menu_items order by sort_order,name`,
    sql`select id from namche.images order by id`,
  ]);
  return { items, images: images.map(x => x.id) };
}

export default async function Admin() {
  const staff = await session();
  if (!staff) return <AdminLogin />;
  const [menu, bookings] = await Promise.all([
    loadMenu().catch(() => null),
    (useMySQL ? mysqlReservations() : sql`select id,name,email,phone,to_char(date,'YYYY-MM-DD') as date,
      to_char(time,'HH24:MI') as time,guests,notes,status,cancellation_note,table_id,seat_ids
      from namche.reservations order by date desc,time desc`).catch(() => null),
  ]);
  const importing = historyPending();
  return (
    <AdminDashboard
      key={String(Boolean(menu))}
      menuAvailable={Boolean(menu)}
      historyPending={importing}
      independentBookings={useMySQL && !importing}
      historyLoaded={hasBookingHistory()}
      canMarket={useMySQL && staff.id === 'owner'}
      bookingsAvailable={Boolean(bookings)}
      items={JSON.parse(JSON.stringify(menu?.items ?? []))}
      reservations={JSON.parse(JSON.stringify(bookings ?? []))}
      images={menu?.images ?? []}
    />
  );
}
