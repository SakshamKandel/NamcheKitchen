export const address = '1230 Wellington St. W, Ottawa, ON K1Y 3A1, Canada';
export const signup = 'Yes, email me offers and news from Namche Kitchen. I can unsubscribe at any time.';
export type Customer = {
  email: string; name: string; phone: string; bookings: number; lastDate: string;
  status: 'Subscribed' | 'Unsubscribed' | 'No opt-in';
};
export type Campaign = {
  id: string; subject: string; created: string; total: number; pending: number;
  sent: number; failed: number; skipped: number; sending: number;
};
export type MarketingData = {
  customers: Customer[]; campaigns: Campaign[]; sender: string; configured: boolean; audience: string;
};

export function customersCsv(customers: Customer[]) {
  function quote(value: string | number) {
    const raw = String(value).replace(/[\r\n\t\0]/g,' ');
    const safe = /^[\s\uFEFF]*[=+@\-＝＋＠－]/u.test(raw) ? "'"+raw : raw;
    return '"'+safe.replaceAll('"','""')+'"';
  }
  return '\uFEFF'+[
    ['Name','Email','Phone','Total bookings','Latest booking date (Ottawa)','Marketing status'],
    ...customers.map(c=>[c.name,c.email,c.phone,c.bookings,c.lastDate,c.status]),
  ].map(row=>row.map(quote).join(',')).join('\r\n')+'\r\n';
}
