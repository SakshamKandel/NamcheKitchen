import { z } from 'zod';
import { session, sameOrigin } from '@/lib/auth';
import { useMySQL } from '@/lib/booking-mysql';
import { marketingSender, mailConfigured, sendOffer } from '@/lib/marketing-email';
import { customersCsv } from '@/lib/marketing-shared';
import { campaigns, customerList, deliverBatch, fingerprint, queueCampaign, recordConsent, subscribedEmails } from '@/lib/marketing-store';

export const runtime='nodejs';
export const dynamic='force-dynamic';
const headers={'Cache-Control':'private, no-store'};
const error=(error:string,status:number)=>Response.json({error},{status,headers});
const rejected=()=>error('Owner sign-in required.',403);
const unavailable=()=>error('Marketing is unavailable. Refresh to check campaign progress.',503);
const schema=z.discriminatedUnion('action',[
  z.object({action:z.literal('consent'),email:z.email().max(254),subscribe:z.boolean(),evidence:z.string().trim().max(400)}),
  z.object({action:z.literal('send'),id:z.uuid(),confirmed:z.literal(true),audience:z.string().regex(/^[a-f0-9]{64}$/),
    subject:z.string().trim().min(1).max(140).regex(/^[^\x00-\x1f\x7f]+$/),
    body:z.string().trim().min(1).max(4000)}),
  z.object({action:z.literal('continue'),id:z.uuid()}),
]);

export async function GET(request:Request) {
  try {
    if(!useMySQL || (await session())?.id!=='owner') return rejected();
    const customers=await customerList();
    const scope=new URL(request.url).searchParams.get('export');
    if(scope) {
      if(scope!=='all' && scope!=='subscribers') return error('Invalid export.',400);
      const list=scope==='all'?customers:customers.filter(c=>c.status==='Subscribed');
      return new Response(customersCsv(list),{headers:{
        ...headers,'Content-Type':'text/csv; charset=utf-8',
        'Content-Disposition':'attachment; filename="namche-'+scope+'-'+new Date().toISOString().slice(0,10)+'.csv"',
      }});
    }
    return Response.json({customers,campaigns:await campaigns(),sender:marketingSender,
      configured:mailConfigured,audience:fingerprint(subscribedEmails(customers))},{headers});
  } catch { return unavailable(); }
}

export async function POST(request:Request) {
  try {
    if(!useMySQL || !sameOrigin(request) || (await session())?.id!=='owner') return rejected();
    const text=await request.text();
    if(text.length>12000) return error('Message too long.',400);
    let input: unknown;
    try { input=JSON.parse(text); } catch { return error('Invalid request.',400); }
    const parsed=schema.safeParse(input);
    if(!parsed.success) return error('Check the required fields and try again.',400);
    const data=parsed.data;
    if(data.action==='consent') {
      if(data.subscribe && data.evidence.length<8) return error('Record when and how the customer agreed.',400);
      if(!await recordConsent(data.email.toLowerCase(),data.subscribe,data.evidence,'owner')) return error('Customer not found.',404);
      return Response.json({ok:true},{headers});
    }
    if(!mailConfigured) return error('Email delivery is not configured.',503);
    if(data.action==='send'){
      const result=await queueCampaign(data,'owner');
      if(result==='changed') return error('The subscriber list changed. Refresh and review it again.',409);
      if(result==='duplicate') return error('Already queued. Check campaign history.',409);
      return Response.json({ok:true},{headers});
    }
    const progress=await deliverBatch(data.id,sendOffer);
    return progress?Response.json(progress,{headers}):error('Campaign not found.',404);
  } catch {return unavailable();}
}
