import nodemailer from 'nodemailer';
import { address } from './marketing-shared';

export const marketingSender=process.env.SMTP_USER || 'connect@namchekitchen.ca';
export const mailConfigured=Boolean(process.env.SMTP_PASSWORD && process.env.SMTP_USER);
const escape=(value:string)=>value.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));

export async function sendOffer(email:string,token:string,subject:string,body:string) {
  if(!mailConfigured) throw new Error('SMTP is unavailable');
  const unsubscribe='https://namchekitchen.ca/offers/unsubscribe?token='+token;
  const transport=nodemailer.createTransport({
    host:process.env.SMTP_HOST||'smtp.hostinger.com',port:Number(process.env.SMTP_PORT||465),
    secure:(process.env.SMTP_SECURE||'true')==='true',
    auth:{user:marketingSender,pass:process.env.SMTP_PASSWORD},
    connectionTimeout:8000,greetingTimeout:8000,socketTimeout:15000,
    disableFileAccess:true,disableUrlAccess:true,
  });
  const result=await transport.sendMail({
    from:{name:'Namche Kitchen',address:marketingSender},
    to:{name:'',address:email},subject,
    headers:{'List-Unsubscribe':'<'+unsubscribe+'>','List-Unsubscribe-Post':'List-Unsubscribe=One-Click'},
    text:body+'\n\nBook a table at https://namchekitchen.ca/reservations\n\nNamche Kitchen\n'+address+'\n(613) 761-1616\nUnsubscribe from offers: '+unsubscribe,
    html:`<div style="max-width:580px;margin:auto;background:#fffdf6;color:#17382d;font:16px/1.65 Arial,sans-serif">
      <div style="background:#15382e;color:#f5f2e9;letter-spacing:3px;padding:24px">NAMCHE KITCHEN</div>
      <div style="padding:24px"><h1 style="font-size:25px;line-height:1.2">${escape(subject)}</h1>
      <p>${escape(body).replace(/\r?\n/g,'<br>')}</p>
      <a href="https://namchekitchen.ca/reservations" style="display:inline-block;margin:10px 0;padding:12px 20px;background:#e9b461;color:#14372c;text-decoration:none">Book a table</a>
      <p style="border-top:1px solid #ddd;padding-top:16px;font-size:13px">Namche Kitchen<br>${address}<br>(613) 761-1616<br>
      <a style="color:#15382e" href="${unsubscribe}">Unsubscribe from offers</a></p></div></div>`,
  });
  if(!result.accepted.length) throw new Error('Message not accepted');
}
