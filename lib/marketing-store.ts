import { createHash, randomBytes } from 'node:crypto';
import type { PoolConnection } from 'mysql2/promise';
import { mysqlDatabase, mysqlWrite, rows } from './booking-mysql';
import { signup, type Campaign, type Customer } from './marketing-shared';

const schema = [
  `CREATE TABLE IF NOT EXISTS marketing_contacts (
    email VARCHAR(254) PRIMARY KEY, subscribed BOOLEAN NOT NULL, token CHAR(64) UNIQUE NOT NULL,
    changed_at DATETIME(6) NOT NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin`,
  `CREATE TABLE IF NOT EXISTS marketing_consent_log (
    id BIGINT AUTO_INCREMENT PRIMARY KEY, email VARCHAR(254) NOT NULL, subscribed BOOLEAN NOT NULL,
    source VARCHAR(40) NOT NULL, evidence TEXT NOT NULL, recorded_at DATETIME(6) NOT NULL, INDEX(email)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin`,
  `CREATE TABLE IF NOT EXISTS marketing_campaigns (
    id CHAR(36) PRIMARY KEY, subject VARCHAR(140) NOT NULL, body TEXT NOT NULL,
    created_by VARCHAR(64) NOT NULL, created_at DATETIME(6) NOT NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  `CREATE TABLE IF NOT EXISTS marketing_delivery (
    campaign_id CHAR(36) NOT NULL, email VARCHAR(254) COLLATE utf8mb4_bin NOT NULL,
    state ENUM('pending','sending','sent','failed','skipped') NOT NULL DEFAULT 'pending',
    updated_at DATETIME(6) NOT NULL, PRIMARY KEY(campaign_id,email), INDEX(campaign_id,state),
    FOREIGN KEY(campaign_id) REFERENCES marketing_campaigns(id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
];

async function prepare() {
  const db = await mysqlDatabase();
  for (const ddl of schema) await db.query(ddl);
  return db;
}
let setup: ReturnType<typeof prepare> | undefined;
export function marketingDb() {
  return setup ??= prepare().catch(error=>{ setup=undefined; throw error; });
}

export async function customerList(tx?:PoolConnection): Promise<Customer[]> {
  const records = await rows(tx ?? await marketingDb(),`
    SELECT r.normalized_email,r.name,r.phone,r.bookings,r.last_date,c.subscribed
    FROM (
      SELECT name,phone,LOWER(TRIM(email)) COLLATE utf8mb4_bin normalized_email,
        COUNT(*) OVER (PARTITION BY LOWER(TRIM(email)) COLLATE utf8mb4_bin) bookings,
        MAX(date) OVER (PARTITION BY LOWER(TRIM(email)) COLLATE utf8mb4_bin) last_date,
        ROW_NUMBER() OVER (PARTITION BY LOWER(TRIM(email)) COLLATE utf8mb4_bin ORDER BY created_at DESC,id DESC) pos
      FROM reservations WHERE TRIM(email)<>''
    ) r LEFT JOIN marketing_contacts c ON c.email=r.normalized_email
    WHERE r.pos=1 ORDER BY r.last_date DESC,r.normalized_email`);
  return records.map(r=>({
    email:r.normalized_email,name:r.name,phone:r.phone,bookings:Number(r.bookings),lastDate:r.last_date,
    status:r.subscribed===null?'No opt-in':r.subscribed?'Subscribed':'Unsubscribed',
  }));
}

export const subscribedEmails = (people:Customer[]) => people.filter(c=>c.status==='Subscribed').map(c=>c.email).sort();
export const fingerprint = (emails:string[])=>createHash('sha256').update(JSON.stringify(emails)).digest('hex');

async function updateConsent(tx:PoolConnection,email:string,allow:boolean,source:string,evidence:string) {
  const [current]=await rows(tx,'SELECT subscribed FROM marketing_contacts WHERE email=? FOR UPDATE',[email]);
  if (current && (Boolean(current.subscribed)===allow || source==='booking')) return;
  await tx.execute(`INSERT INTO marketing_contacts(email,subscribed,token,changed_at)
    VALUES(?,?,?,UTC_TIMESTAMP(6)) ON DUPLICATE KEY UPDATE subscribed=VALUES(subscribed),changed_at=VALUES(changed_at)`,
    [email,allow,randomBytes(32).toString('hex')]);
  await tx.execute(`INSERT INTO marketing_consent_log(email,subscribed,source,evidence,recorded_at)
    VALUES(?,?,?,?,UTC_TIMESTAMP(6))`,[email,allow,source,evidence]);
}

// A future booking cannot silently undo a previous unsubscribe.
export function bookingConsent(tx:PoolConnection,email:string,id:string) {
  return updateConsent(tx,email.toLowerCase().trim(),true,'booking',id+' | '+signup);
}

export async function recordConsent(email:string,allow:boolean,evidence:string,staff:string) {
  await marketingDb();
  return mysqlWrite(async tx=>{
    const [found]=await rows(tx,'SELECT id FROM reservations WHERE LOWER(TRIM(email)) COLLATE utf8mb4_bin=? LIMIT 1',[email]);
    if (!found) return false;
    await updateConsent(tx,email,allow,'staff',staff+' | '+evidence);
    return true;
  });
}

export async function unsubscribe(token:string) {
  await marketingDb();
  return mysqlWrite(async tx=>{
    const [found]=await rows(tx,'SELECT email FROM marketing_contacts WHERE token=?',[token]);
    if (!found) return false;
    await updateConsent(tx,found.email,false,'unsubscribe','Email preference link');
    return true;
  });
}

export async function campaigns(): Promise<Campaign[]> {
  const data=await rows(await marketingDb(),`SELECT c.id,c.subject,c.created_at,COUNT(*) AS total,
    SUM(d.state='pending') AS pending_count,SUM(d.state='sending') AS sending_count,
    SUM(d.state='sent') AS sent_count,SUM(d.state='failed') AS failed_count,SUM(d.state='skipped') AS skipped_count
    FROM marketing_campaigns c JOIN marketing_delivery d ON c.id=d.campaign_id
    GROUP BY c.id,c.subject,c.created_at ORDER BY c.created_at DESC LIMIT 25`);
  return data.map(r=>({id:r.id,subject:r.subject,created:r.created_at,total:Number(r.total),
    pending:Number(r.pending_count),sending:Number(r.sending_count),sent:Number(r.sent_count),
    failed:Number(r.failed_count),skipped:Number(r.skipped_count)}));
}

export async function queueCampaign(input:{id:string;subject:string;body:string;audience:string},staff:string) {
  await marketingDb();
  return mysqlWrite(async tx=>{
    const [existing]=await rows(tx,'SELECT id FROM marketing_campaigns WHERE id=?',[input.id]);
    if (existing) return 'duplicate';
    const emails=subscribedEmails(await customerList(tx));
    if (!emails.length || fingerprint(emails)!==input.audience) return 'changed';
    await tx.execute('INSERT INTO marketing_campaigns(id,subject,body,created_by,created_at) VALUES(?,?,?,?,UTC_TIMESTAMP(6))',
      [input.id,input.subject,input.body,staff]);
    for(const email of emails) await tx.execute('INSERT INTO marketing_delivery(campaign_id,email,updated_at) VALUES(?,?,UTC_TIMESTAMP(6))',[input.id,email]);
    return 'queued';
  });
}

export async function deliverBatch(id:string,send:(email:string,token:string,subject:string,body:string)=>Promise<void>) {
  const db=await marketingDb();
  const [campaign]=await rows(db,'SELECT subject,body FROM marketing_campaigns WHERE id=?',[id]);
  if(!campaign) return null;
  // Only claim pending deliveries. An interrupted SMTP handoff has an unknown
  // outcome and must never be retried automatically.
  const batch=await mysqlWrite(async tx=>{
    const recipients=await rows(tx,"SELECT email FROM marketing_delivery WHERE campaign_id=? AND state='pending' ORDER BY email LIMIT 3 FOR UPDATE",[id]);
    for(const r of recipients) await tx.execute("UPDATE marketing_delivery SET state='sending',updated_at=UTC_TIMESTAMP(6) WHERE campaign_id=? AND email=?",[id,r.email]);
    return recipients;
  });
  await Promise.all(batch.map(async ({email})=>{
    const [contact]=await rows(db,'SELECT token FROM marketing_contacts WHERE subscribed=1 AND email=?',[email]);
    let state='skipped';
    if(contact) {
      try {
        await send(email,contact.token,campaign.subject,campaign.body);
        state='sent';
      } catch { state='failed'; }
    }
    await db.execute('UPDATE marketing_delivery SET state=?,updated_at=UTC_TIMESTAMP(6) WHERE campaign_id=? AND email=?',[state,id,email]);
  }));
  const [remaining]=await rows(db,"SELECT COUNT(*) n FROM marketing_delivery WHERE campaign_id=? AND state='pending'",[id]);
  return {pending:Number(remaining.n)};
}
