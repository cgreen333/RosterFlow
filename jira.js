export class JiraFollowups {
  constructor(db,config={}, {fetcher=fetch,now=()=>Date.now()}={}) {
    Object.assign(this,{db,config,fetcher,now});
    db.exec(`CREATE TABLE IF NOT EXISTS jira_followups(batch_id TEXT PRIMARY KEY,site TEXT,project TEXT,label TEXT,issue_key TEXT,state TEXT,next_attempt INTEGER DEFAULT 0,updated_at TEXT,error TEXT)`);
    const {site,email,token,project,issueTypeId,cloudId}=config;
    this.configured=!!(site&&email&&token&&project&&issueTypeId);
    if(this.configured&&(!/^https:\/\/[a-z0-9-]+\.atlassian\.net$/.test(site)||! /^[A-Z][A-Z0-9_]{0,20}$/.test(project)||! /^\d+$/.test(issueTypeId)||(cloudId&&!/^[a-f0-9-]{36}$/i.test(cloudId)))) {
      this.configured=false;this.configurationError='Check the Jira site URL, project key, issue type ID, and optional cloud ID.';
    }
    this.root=cloudId?`https://api.atlassian.com/ex/jira/${cloudId}`:site;
  }
  status(){return {configured:this.configured,error:this.configurationError,followups:this.db.prepare('SELECT * FROM jira_followups ORDER BY rowid DESC LIMIT 30').all().map(row=>({...row,url:row.issue_key?`${row.site}/browse/${row.issue_key}`:null}))};}
  async call(path,method='GET',body){
    const res=await this.fetcher(this.root+path,{method,headers:{Authorization:'Basic '+Buffer.from(this.config.email+':'+this.config.token).toString('base64'),Accept:'application/json','Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(10000),redirect:'error'});
    if(!res.ok){const error=new Error(`Jira returned HTTP ${res.status}. Check project permissions, token, issue type, and required fields.`);error.status=res.status;error.wait=Number(res.headers.get('retry-after'));throw error;}
    return res.status===204?null:res.json();
  }
  async track(batch,{manual=false}={}){
    if(!this.configured)return this.status();
    const previous=this.db.prepare('SELECT * FROM jira_followups WHERE batch_id=?').get(batch.id);
    if(!previous&&batch.status!=='needs_review')return this.status();
    if(previous&&(previous.site!==this.config.site||previous.project!==this.config.project)){if(manual)throw Error('This batch is already tied to a different Jira site/project. Review that ticket first.');return this.status();}
    if(previous?.next_attempt>this.now()){if(manual)throw Error('Wait until the Jira retry time, then refresh and retry');return this.status();}
    if(previous&&['creating','unknown','failed','rate_limited'].includes(previous.state)&&!manual)return this.status();
    const label='rosterflow-'+batch.id.replaceAll('-','');
    if(!previous)this.db.prepare("INSERT INTO jira_followups(batch_id,site,project,label,state,updated_at) VALUES(?,?,?,?,'pending',?)").run(batch.id,this.config.site,this.config.project,label,new Date(this.now()).toISOString());
    const row=this.db.prepare('SELECT * FROM jira_followups WHERE batch_id=?').get(batch.id);
    const failed=batch.rows.filter(r=>r.status==='failed').length,verified=batch.rows.filter(r=>r.status==='done').length;
    const text=`RosterFlow batch ${batch.id}\nProvider: ${batch.mode}\nCurrent result: ${batch.status}\nEmployees: ${batch.rows.length}; verified: ${verified}; failed: ${failed}.\n${batch.status==='complete'?'Provisioning recovered. Review this task and close it if appropriate.':'Inspect this batch in the local RosterFlow Activity page. Employee details and errors remain in RosterFlow.'}`;
    const fields={summary:`RosterFlow: ${batch.status==='complete'?'recovered batch':'provisioning needs review'} (${batch.id.slice(0,8)})`,description:{type:'doc',version:1,content:[{type:'paragraph',content:[{type:'text',text}]}]}};
    let creating=false;
    try{
      let key=row.issue_key;
      if(!key){
        const query=new URLSearchParams({jql:`project = "${this.config.project}" AND labels = "${label}"`,maxResults:'2',fields:'key'});
        const found=await this.call('/rest/api/3/search/jql?'+query);
        if(!Array.isArray(found.issues))throw Error('Unexpected Jira search response');
        if(found.issues.length>1)throw Error('Multiple Jira tasks match this batch. Review duplicates in Jira.');
        key=found.issues[0]?.key;
        if(found.issues.length&&!key)throw Error('Invalid Jira search result');
        if(!key&&['creating','unknown'].includes(row.state))throw Error('Ticket creation is uncertain. Check Jira and retry reconciliation later; no second ticket was created.');
        if(!key){
          // Save the intent before the network call; a lost response must not cause another create.
          this.db.prepare("UPDATE jira_followups SET state='creating',next_attempt=?,updated_at=? WHERE batch_id=?").run(this.now()+30000,new Date(this.now()).toISOString(),batch.id);
          creating=true;
          const issue=await this.call('/rest/api/3/issue','POST',{fields:{...fields,project:{key:this.config.project},issuetype:{id:this.config.issueTypeId},labels:['rosterflow',label]}});
          key=issue?.key;
        }
      }
      if(!new RegExp('^'+this.config.project+'-[0-9]+$').test(key||''))throw Error('Jira did not return a valid issue key');
      this.db.prepare('UPDATE jira_followups SET issue_key=? WHERE batch_id=?').run(key,batch.id);
      if(!creating)await this.call('/rest/api/3/issue/'+encodeURIComponent(key),'PUT',{fields});
      this.db.prepare("UPDATE jira_followups SET state='linked',error=NULL,next_attempt=0,updated_at=? WHERE batch_id=?").run(new Date(this.now()).toISOString(),batch.id);
    }catch(error){
      const uncertain=creating&&(!error.status||error.status>=500)||['creating','unknown'].includes(row.state);
      const state=error.status===429?'rate_limited':uncertain?'unknown':'failed';
      const seconds=error.status===429?Math.min(3600,Math.max(30,Number.isFinite(error.wait)?error.wait:60)):30;
      // Never persist a fetch exception, which could contain a credential or response body.
      const message=error.status?`Jira HTTP ${error.status}. Check access, token, issue type, or required fields.`:uncertain?'Creation uncertain. Search Jira for label '+label+' before trying again.':'Jira reconciliation failed. Check the project and matching ticket label.';
      this.db.prepare('UPDATE jira_followups SET state=?,error=?,next_attempt=?,updated_at=? WHERE batch_id=?').run(state,message,this.now()+seconds*1000,new Date(this.now()).toISOString(),batch.id);
    }
    return this.status();
  }
}
