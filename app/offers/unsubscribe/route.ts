import { unsubscribe } from '@/lib/marketing-store';
import { useMySQL } from '@/lib/booking-mysql';

export const runtime='nodejs';
function page(message:string,confirm=false,status=200) {
  return new Response(`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Namche Kitchen email preferences</title>
  <style>body{background:#15382e;color:#fffdf6;font:18px/1.55 system-ui;margin:0}main{max-width:32rem;margin:12vh auto;padding:28px}h1{line-height:1.2}button{padding:14px 22px;background:#edb865;color:#14372c;border:none;border-radius:4px;font:inherit;cursor:pointer}a{color:#edb865}</style>
  <main>NAMCHE KITCHEN<h1>Email preferences</h1><p>${message}</p>
  ${confirm?'<form method="post"><button type="submit">Unsubscribe from offers</button></form>':''}
  <p>Reservation emails will continue as usual.</p><a href="/">Back to Namche Kitchen</a></main></html>`,
  {status,headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','Referrer-Policy':'no-referrer',
    'X-Robots-Tag':'noindex, nofollow','Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'"}});
}
const invalid=()=>page('This link is invalid. Contact connect@namchekitchen.ca for help.',false,400);
function token(request:Request){
  const value=new URL(request.url).searchParams.get('token')||'';
  return /^[0-9a-f]{64}$/.test(value)?value:'';
}
export function GET(request:Request) {
  return token(request)?page('Would you like to stop receiving offers and news from Namche Kitchen?',true):invalid();
}
export async function POST(request:Request) {
  try {
    const key=token(request);
    if (!useMySQL || !key || !await unsubscribe(key)) return invalid();
    return page('You have unsubscribed from Namche Kitchen offers.');
  } catch {return page('Please try again or email connect@namchekitchen.ca.',false,503);}
}
