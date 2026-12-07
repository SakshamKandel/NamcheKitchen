import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import { RESERVATIONS_ENABLED } from '@/lib/features';
export function PageIntro({label,title,children}:{label:string;title:string;children?:React.ReactNode}){return <section className="page-intro"><span className="eyebrow">{label}</span><h1>{title}</h1>{children&&<div className="intro-copy">{children}</div>}</section>}
export function TableCTA(){
  if (!RESERVATIONS_ENABLED) {
    return (
      <section className="table-cta">
        <span className="eyebrow">Good food. WARM COMPANY.</span>
        <h2>Come visit us<br /><em>on Wellington St. W.</em></h2>
        <p>Walk-ins welcome. Come hungry, leave with a little taste of Nepal—or order online anytime.</p>
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', justifyContent: 'center' }}>
          <Link href="/visit" className="button gold">Visit Us <ArrowUpRight size={18} /></Link>
          <a href="https://online.namchekitchen.ca/" className="button dark">Online Order <ArrowUpRight size={18} /></a>
        </div>
      </section>
    );
  }
  return <section className="table-cta"><span className="eyebrow">Good food. WARM COMPANY.</span><h2>Your table<br/><em>is waiting.</em></h2><p>Come hungry. Leave with a little taste of Nepal.</p><Link href="/reservations" className="button gold">Reserve a table <ArrowUpRight size={18}/></Link></section>;
}
export const money=(value:number|string|null)=>value===null?'Ask your server':`$${Number(value).toFixed(Number(value)%1?2:0)}`;
