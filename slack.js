import {createHash,randomUUID} from 'node:crypto';

export class SlackNotifications {
  constructor(db,webhook,{fetcher=fetch,now=()=>Date.now()}={}) {
    if(webhook&&!/^https:\/\/hooks\.slack\.com\/services\/[A-Za-z0-9_-]+\/[A-Za-z0-9_-]+\/[A-Za-z0-9_-]+$/.test(webhook))throw Error('SLACK_WEBHOOK_URL must be a Slack incoming webhook URL');
    Object.assign(this,{db,webhook,fetcher,now});
    db.exec(`CREATE TABLE IF NOT EXISTS slack_outbox(id TEXT PRIMARY KEY,event_key TEXT UNIQUE,payload TEXT,state TEXT,attempts INTEGER DEFAULT 0,next_attempt INTEGER DEFAULT 0,updated_at TEXT,error TEXT)`);
  }
  status(){
    return {configured:!!this.webhook,deliveries:this.db.prepare('SELECT id,state,attempts,next_attempt,updated_at,error FROM slack_outbox ORDER BY rowid DESC LIMIT 20').all()};
  }
  async notify(batch){
    if(!this.webhook)return;
    const summary={batch:batch.id,mode:batch.mode,status:batch.status,rows:batch.rows.map(r=>({id:r.desired.employee_id,status:r.status,attempts:r.attempts}))};
    const key=createHash('sha256').update(JSON.stringify(summary)).digest('hex');
    const verified=batch.rows.filter(r=>r.status==='done').length,failed=batch.rows.filter(r=>r.status==='failed').length;
    const text=`RosterFlow · ${batch.status==='complete'?'Batch verified':'Batch needs attention'}\nBatch: ${batch.id}\nMode: ${batch.mode}\nEmployees: ${batch.rows.length} · Verified: ${verified} · Failed: ${failed}`;
    const payload={text,blocks:[{type:'header',text:{type:'plain_text',text:batch.status==='complete'?'RosterFlow: batch verified':'RosterFlow: action needed'}},{type:'section',text:{type:'plain_text',text:`${batch.rows.length} employees · ${verified} verified · ${failed} failed\nBatch ${batch.id}\nProvider: ${batch.mode}`}},{type:'context',elements:[{type:'plain_text',text:'Review details in RosterFlow. No passwords or enrollment links are included in this notification.'}]}]};
    this.db.prepare("INSERT OR IGNORE INTO slack_outbox(id,event_key,payload,state,updated_at) VALUES(?,?,?,'pending',?)").run(randomUUID(),key,JSON.stringify(payload),new Date(this.now()).toISOString());
    const row=this.db.prepare('SELECT * FROM slack_outbox WHERE event_key=?').get(key);
    if(row.state==='pending')await this.deliver(row.id);
  }
  async retry(id,confirm){
    if(confirm!=='SEND')throw Error('Confirm Slack redelivery with SEND');
    if(!this.webhook)throw Error('Slack is not configured');
    const row=this.db.prepare('SELECT * FROM slack_outbox WHERE id=?').get(id);
    if(!row)throw Error('Slack notification not found');
    if(row.state==='sent')return this.status();
    if(this.now()<row.next_attempt)throw Error('Wait until the Slack retry time before sending again');
    await this.deliver(id);return this.status();
  }
  async deliver(id){
    const row=this.db.prepare('SELECT * FROM slack_outbox WHERE id=?').get(id);
    if(row.state==='sent')return;
    // A process interruption can leave delivery uncertain. Only an operator retries it.
    const locked=this.db.prepare("UPDATE slack_outbox SET state='sending',attempts=attempts+1,next_attempt=?,updated_at=? WHERE id=? AND state=?").run(this.now()+30000,new Date(this.now()).toISOString(),id,row.state);
    if(!locked.changes)return;
    let state='unknown',error='Delivery was not confirmed. Check Slack before retrying.',retry=this.now()+30000;
    try{
      const response=await this.fetcher(this.webhook,{method:'POST',headers:{'Content-Type':'application/json'},body:row.payload,signal:AbortSignal.timeout(10000),redirect:'error'});
      if(response.status===200&&(await response.text()).trim()==='ok'){state='sent';error=null;}
      else if(response.status===429){state='rate_limited';error='Slack rate limit reached';const wait=Number(response.headers.get('retry-after'));retry=this.now()+Math.min(3600,Math.max(30,Number.isFinite(wait)?wait:60))*1000;}
      else {state='failed';error=`Slack returned HTTP ${response.status}. Check the app and channel configuration.`;}
    }catch{}
    this.db.prepare('UPDATE slack_outbox SET state=?,error=?,next_attempt=?,updated_at=? WHERE id=?').run(state,error,retry,new Date(this.now()).toISOString(),id);
  }
}
