import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {SlackNotifications} from '../slack.js';
import {Workflow} from '../workflow.js';
import {DemoProvider} from '../providers.js';
const webhook='https://hooks.slack.com/services/TEST/CHANNEL/secret';
const batch={id:'batch',mode:'demo',status:'complete',rows:[{desired:{employee_id:'1001',email:'private@example.test'},status:'done',attempts:1}]};
async function use(fn){const db=new DatabaseSync(':memory:');try{await fn(db);}finally{db.close();}}
test('Slack payload excludes employee information and repeated events do not resend',()=>use(async db=>{
 let calls=0;const slack=new SlackNotifications(db,webhook,{fetcher:async(url,options)=>{calls++;assert.equal(url,webhook);assert(!options.body.includes('private@example'));assert(!options.body.includes('1001'));return new Response('ok');}});
 await slack.notify(batch);await slack.notify(batch);assert.equal(calls,1);assert.equal(slack.status().deliveries[0].state,'sent');assert(!JSON.stringify(slack.status()).includes(webhook));
}));
test('missing configuration sends nothing and invalid destinations fail closed',()=>use(async db=>{
 const slack=new SlackNotifications(db,undefined,{fetcher:()=>{throw Error('must not send');}});await slack.notify(batch);assert.equal(slack.status().configured,false);assert.throws(()=>new SlackNotifications(db,'https://example.test/secret'));
}));
test('unknown delivery requires explicit retry and rate limits respect retry-after',()=>use(async db=>{
 let now=1000,calls=0;const slack=new SlackNotifications(db,webhook,{now:()=>now,fetcher:async()=>{calls++;if(calls===1)throw Error(webhook);if(calls===2)return new Response('limited',{status:429,headers:{'Retry-After':'120'}});return new Response('ok');}});
 await slack.notify(batch);const id=slack.status().deliveries[0].id;assert.equal(slack.status().deliveries[0].state,'unknown');await slack.notify(batch);assert.equal(calls,1);
 await assert.rejects(slack.retry(id,'yes'));await assert.rejects(slack.retry(id,'SEND'),/Wait/);now+=30000;await slack.retry(id,'SEND');assert.equal(slack.status().deliveries[0].state,'rate_limited');now+=119000;await assert.rejects(slack.retry(id,'SEND'),/Wait/);now+=1000;await slack.retry(id,'SEND');assert.equal(slack.status().deliveries[0].state,'sent');
}));
test('Slack outage does not change successful provisioning status',()=>use(async db=>{
 const flow=new Workflow(db,new DemoProvider(db));flow.notifications=new SlackNotifications(db,webhook,{fetcher:async()=>new Response('unavailable',{status:503})});
 const b=await flow.preview('employee_id,first_name,last_name,email,department,status\n1001,Alex,Rivera,alex@example.test,Operations,active');assert.equal((await flow.execute(b.id,'APPLY')).status,'complete');assert.equal(flow.notifications.status().deliveries[0].state,'failed');
}));

test('delivery status survives restart and uncertain sends are not automatically repeated',()=>use(async db=>{
 let calls=0;const options={fetcher:async()=>{calls++;throw Error('Response lost');}};
 let slack=new SlackNotifications(db,webhook,options);await slack.notify(batch);
 slack=new SlackNotifications(db,webhook,options);await slack.notify(batch);
 assert.equal(calls,1);assert.equal(slack.status().deliveries[0].state,'unknown');
}));
