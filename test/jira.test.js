import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {JiraFollowups} from '../jira.js';
import {Workflow} from '../workflow.js';
import {DemoProvider} from '../providers.js';
const config={site:'https://example.atlassian.net',email:'tester@example.test',token:'fake-token',project:'IT',issueTypeId:'10001'};
const batch={id:'12345678-1234-1234-1234-123456789012',mode:'demo',status:'needs_review',rows:[{status:'failed',desired:{employee_id:'1001',email:'private@example.test'}}]};
async function use(fn){const db=new DatabaseSync(':memory:');try{await fn(db);}finally{db.close();}}
const response=(value,status=200)=>new Response(status===204?null:JSON.stringify(value),{status});
test('failed batch creates one task, repeated attempts update it, recovery does not close it automatically',()=>use(async db=>{
 const calls=[];const jira=new JiraFollowups(db,config,{fetcher:async(url,options)=>{calls.push({url,...options});if(url.includes('search/jql'))return response({issues:[]});if(options.method==='POST')return response({key:'IT-1'},201);return response(null,204);}});
 await jira.track(batch);await jira.track(batch);await jira.track({...batch,status:'complete'});
 assert.equal(calls.filter(c=>c.method==='POST').length,1);assert.equal(calls.filter(c=>c.method==='PUT').length,2);
 const body=calls.find(c=>c.method==='POST').body;assert(!body.includes('private@example.test'));assert(!body.includes('1001'));assert.match(body,/"type":"doc"/);
 const status=jira.status();assert.equal(status.followups[0].url,'https://example.atlassian.net/browse/IT-1');assert(!JSON.stringify(status).includes(config.token));
}));
test('lost create response is reconciled by label without another POST',()=>use(async db=>{
 let now=1000,posts=0,found=false;const jira=new JiraFollowups(db,config,{now:()=>now,fetcher:async(url,options)=>{if(url.includes('search/jql'))return response({issues:found?[{key:'IT-2'}]:[]});if(options.method==='POST'){posts++;throw Error('Response lost');}return response(null,204);}});
 await jira.track(batch);assert.equal(jira.status().followups[0].state,'unknown');await jira.track(batch);assert.equal(posts,1);
 now+=31000;await jira.track(batch,{manual:true});assert.equal(posts,1);assert.equal(jira.status().followups[0].state,'unknown');
 now+=31000;found=true;await jira.track(batch,{manual:true});assert.equal(jira.status().followups[0].issue_key,'IT-2');assert.equal(posts,1);
}));
test('missing or invalid optional config makes no requests and exposes no token',()=>use(async db=>{
 const jira=new JiraFollowups(db,{...config,site:'http://untrusted.test'});assert.equal(jira.status().configured,false);
 await jira.track(batch);assert.equal(jira.status().followups.length,0);
 const missing=new JiraFollowups(db,{});assert.equal(missing.status().configured,false);
}));
test('successful batches never create follow-ups; Jira failures do not undo provisioning',()=>use(async db=>{
 const jira=new JiraFollowups(db,config,{fetcher:async()=>response({},503)});
 await jira.track({...batch,status:'complete'});assert.equal(jira.status().followups.length,0);
 const flow=new Workflow(db,new DemoProvider(db));flow.jira=jira;
 const b=await flow.preview('employee_id,first_name,last_name,email,department,status\n1001,Alex,Rivera,alex@example.test,Operations,active');
 assert.equal((await flow.execute(b.id,'APPLY')).status,'complete');
 await jira.track(batch);assert.equal(jira.status().followups[0].state,'failed');
}));
test('scoped-token API gateway is explicit, 429 respects retry time',()=>use(async db=>{
 let now=1000;const jira=new JiraFollowups(db,{...config,cloudId:'11111111-1111-1111-1111-111111111111'},{now:()=>now,fetcher:async(url)=>{assert(url.startsWith('https://api.atlassian.com/ex/jira/'));return new Response('limited',{status:429,headers:{'Retry-After':'120'}});}});
 await jira.track(batch);assert.equal(jira.status().followups[0].state,'rate_limited');await assert.rejects(jira.track(batch,{manual:true}),/Wait/);
}));
test('workflow failure creates a follow-up and provisioning retry updates the same task',()=>use(async db=>{
 let unavailable=true,posts=0,puts=0;
 const provider=new DemoProvider(db),create=provider.create.bind(provider);
 provider.create=async r=>{if(unavailable)throw Error('Test provider unavailable');await create(r);};
 const flow=new Workflow(db,provider);
 flow.jira=new JiraFollowups(db,config,{fetcher:async(url,options)=>{
  if(url.includes('search/jql'))return response({issues:[]});
  if(options.method==='POST'){posts++;return response({key:'IT-3'},201);}
  puts++;assert.match(options.body,/Provisioning recovered/);return response(null,204);
 }});
 const b=await flow.preview('employee_id,first_name,last_name,email,department,status\n1001,Alex,Rivera,alex@example.test,Operations,active');
 assert.equal((await flow.execute(b.id,'APPLY')).status,'needs_review');assert.equal(posts,1);
 unavailable=false;assert.equal((await flow.execute(b.id,'APPLY')).status,'complete');
 assert.equal(posts,1);assert.equal(puts,1);assert.equal(flow.jira.status().followups[0].issue_key,'IT-3');
}));
