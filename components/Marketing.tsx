'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Download, Mail, Send, Users, X, ChevronRight } from 'lucide-react';
import { address, type Customer, type MarketingData } from '@/lib/marketing-shared';
import styles from './Marketing.module.css';

const endpoint='/api/admin/marketing';
const failure=(e:unknown)=>e instanceof Error?e.message:'Unable to reach the server.';
async function api(body?:object) {
  const response=await fetch(endpoint,{cache:'no-store',method:body?'POST':'GET',
    body:body?JSON.stringify(body):undefined,headers:{'Content-Type':'application/json'}});
  const result=await response.json();
  if(!response.ok) throw new Error(result.error||'Please refresh and sign in again.');
  return result;
}

export default function Marketing(){
  const [data,setData]=useState<MarketingData>();
  const [subject,setSubject]=useState('');
  const [body,setBody]=useState('');
  const [search,setSearch]=useState('');
  const [audience,setAudience]=useState('All customers');
  const [scope,setScope]=useState('all');
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [notice,setNotice]=useState('');
  const [contact,setContact]=useState<Customer>();
  const [evidence,setEvidence]=useState('');
  const [page,setPage]=useState(0);
  const modal=useRef<HTMLDialogElement>(null);
  const active=useRef(true);
  const reload=useCallback(async()=>{
    const state:MarketingData=await api();
    if(active.current) setData(state);
    return state;
  },[]);
  useEffect(()=>{
    active.current=true;
    reload().catch(e=>setError(failure(e)));
    return ()=>{active.current=false;};
  },[reload]);
  if(!data) return <p role="status">{error||'Loading customers…'}</p>;
  const {customers,campaigns,sender}=data;
  const subscribers=customers.filter(c=>c.status==='Subscribed');
  const list=customers.filter(c=>(audience==='All customers'||audience===c.status) &&
    [c.email,c.name,c.phone].join(' ').toLowerCase().includes(search.toLowerCase().trim()));
  const first=page*10;
  function show(customer?:Customer){
    setError('');setNotice('');setContact(customer);setEvidence('');modal.current?.showModal();
  }
  async function changeConsent(){
    if(!contact||busy) return;
    setBusy(true);setError('');
    try {
      await api({action:'consent',email:contact.email,subscribe:contact.status!=='Subscribed',evidence});
      await reload();setPage(0);
      modal.current?.close();setNotice('Email preference saved. No message was sent.');
    }catch(e){setError(failure(e));}finally{setBusy(false);}
  }
  async function send(id:string,start:boolean){
    if(busy||!data) return;
    setBusy(true);setError('');setNotice('');
    try {
      if(start){
        await api({action:'send',id,subject:subject.trim(),body:body.trim(),audience:data.audience,confirmed:true});
        modal.current?.close();setSubject('');setBody('');
      }
      let pending:number;
      do {
        setNotice('Sending individual emails. Keep this tab open until sending finishes.');
        const result=await api({action:'continue',id});
        pending=result.pending;
        await reload();
      } while(pending>0 && active.current);
      setNotice('Sending finished. Check campaign history for the results.');
    }catch(e){
      modal.current?.close();setNotice('');
      setError(failure(e)+' Check campaign history before sending again.');
      await reload().catch(()=>{});
    }finally{setBusy(false);}
  }
  const preview=<div className={styles.preview}>
    <div className={styles.brand}>NAMCHE KITCHEN</div>
    <div className={styles.paper}>
      <h3>{subject.trim()||'Your offer headline'}</h3>
      <p>{body.trim()||'Start writing to see your email here.'}</p>
      <span className={styles.cta}>Book a table</span>
      <footer>Namche Kitchen<br/>{address}<br/>(613) 761-1616<br/><u>Unsubscribe from offers</u></footer>
    </div>
  </div>;
  return <section className={styles.root} aria-label="Marketing">
    <div className={styles.top}>
      <div><span className="eyebrow">NAMCHE KITCHEN</span><h2>Marketing</h2></div>
      <div className={styles.metrics}>
        <span><Users size={19}/><b>{customers.length}</b> Customers</span>
        <span><Mail size={19}/><b>{subscribers.length}</b> Subscribers</span>
      </div>
    </div>
    {error&&<p role="alert" className="form-error">{error}</p>}
    {notice&&<p role="status" className={styles.note}>{notice}</p>}
    <div className={styles.panel}>
      <div className={styles.compose}>
        <div>
          <h3>Send an offer</h3>
          <p className={styles.hint}>From {sender} · To all {subscribers.length} subscribers</p>
          <label>Subject line<input value={subject} maxLength={140} disabled={busy} onChange={e=>setSubject(e.target.value)} placeholder="A little something from Namche"/></label>
          <label>Message<textarea rows={6} maxLength={4000} disabled={busy} value={body} onChange={e=>setBody(e.target.value)} placeholder="Describe your offer, dates and any conditions…"/></label>
          <div className={styles.actions}>
            <button type="button" className="button dark" disabled={busy||!body.trim()||!subject.trim()||!subscribers.length||!data.configured} onClick={()=>show()}>
              Review email <ChevronRight size={17}/>
            </button>
            <span>{body.length} / 4000</span>
          </div>
          {!data.configured&&<p role="alert">Email delivery is not configured.</p>}
          {!subscribers.length&&<p className={styles.hint}>No subscribers yet. Guests can opt in when booking. You can also record permission in Customers below.</p>}
        </div>
        <div><span className="eyebrow">EMAIL PREVIEW</span>{preview}</div>
      </div>
    </div>
    <section className={styles.panel}>
      <div className={styles.top}>
        <div><h3>Export customer details</h3><p className={styles.hint}>One row per email address. Includes name, email, phone, booking count, latest booking date and marketing status.</p></div>
        <div className={styles.actions}>
          <select aria-label="CSV audience" value={scope} onChange={e=>setScope(e.target.value)}>
            <option value="all">All customers ({customers.length})</option>
            <option value="subscribers">Subscribers only ({subscribers.length})</option>
          </select>
          <a className="button dark" href={endpoint+'?export='+scope} download><Download size={16}/> Export CSV</a>
        </div>
      </div>
    </section>
    <section className={styles.panel}>
      <h3>Customers</h3>
      <p className={styles.hint}>A reservation alone does not subscribe a guest. Only record express permission you can document.</p>
      <div className={styles.filters}>
        <input type="search" aria-label="Find customers" placeholder="Search by name, email or phone" value={search} onChange={e=>{setSearch(e.target.value);setPage(0)}}/>
        <select aria-label="Filter customers" value={audience} onChange={e=>{setAudience(e.target.value);setPage(0)}}>
          {['All customers','Subscribed','No opt-in','Unsubscribed'].map(s=><option key={s}>{s}</option>)}
        </select>
      </div>
      <div className={styles.scroll}>
        <table><thead><tr><th>Customer</th><th>Phone</th><th>Bookings</th><th>Latest date</th><th>Email offers</th><th>Manage</th></tr></thead>
        <tbody>{list.slice(first,first+10).map(c=><tr key={c.email}>
          <td><b>{c.name}</b><br/>{c.email}</td><td>{c.phone}</td><td>{c.bookings}</td><td>{c.lastDate}</td>
          <td><span className={c.status==='Subscribed'?styles.active:styles.inactive}>{c.status}</span></td>
          <td><button type="button" className={styles.link} disabled={busy} onClick={()=>show(c)}>{c.status==='Subscribed'?'Unsubscribe':'Record consent'}</button></td>
        </tr>)}</tbody></table>
      </div>
      {!list.length?<p>No matching customers.</p>:<div className={styles.pagination}>
        <span>{first+1}–{Math.min(first+10,list.length)} of {list.length}</span>
        <button type="button" className={styles.link} disabled={!page} onClick={()=>setPage(page-1)}>Previous</button>
        <button type="button" className={styles.link} disabled={first+10>=list.length} onClick={()=>setPage(page+1)}>Next</button>
      </div>}
    </section>
    <section className={styles.panel}>
      <h3>Campaign history</h3>
      {!campaigns.length?<p className={styles.hint}>Your sent offers will appear here.</p>:campaigns.map(c=><div key={c.id} className={styles.history}>
        <div><strong>{c.subject}</strong><p className={styles.hint}>{c.created.slice(0,16)} UTC · {c.total} recipients · {c.sent} accepted · {c.failed} failed · {c.skipped} skipped · {c.pending} queued{c.sending?' · '+c.sending+' unverified':''}</p></div>
        {c.pending>0&&<button type="button" className="button dark small" disabled={busy} onClick={()=>{if(window.confirm('Resume sending “'+c.subject+'” to '+c.pending+' queued recipients?'))void send(c.id,false)}}>Resume sending</button>}
      </div>)}
    </section>
    <dialog ref={modal} className={styles.dialog} onCancel={e=>{if(busy)e.preventDefault()}}>
      <div className={styles.top}><h3>{contact?(contact.status==='Subscribed'?'Unsubscribe customer':'Record email consent'):'Review your offer'}</h3>
        <button type="button" aria-label="Close" disabled={busy} onClick={()=>modal.current?.close()}><X size={20}/></button>
      </div>
      {contact?<><p>{contact.name} · {contact.email}</p>
        {contact.status!=='Subscribed'?<label>When and how did they agree to receive offers?
          <textarea rows={3} maxLength={400} placeholder="Date and source of express consent" value={evidence} onChange={e=>setEvidence(e.target.value)}/>
        </label>:<p>They will stop receiving offers. Booking emails are unaffected.</p>}
        {error&&<p className="form-error" role="alert">{error}</p>}
        <button type="button" className="button dark" disabled={busy||(contact.status!=='Subscribed'&&evidence.trim().length<8)} onClick={changeConsent}>{contact.status==='Subscribed'?'Unsubscribe':'Confirm consent'}</button></>:
        <><p>From {sender}. Each subscriber receives a separate message.</p>{preview}
        <button type="button" className="button dark" disabled={busy} onClick={()=>send(crypto.randomUUID(),true)}><Send size={16}/> Send to {subscribers.length} {subscribers.length===1?'subscriber':'subscribers'}</button></>}
    </dialog>
  </section>;
}
