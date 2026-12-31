import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {DemoProvider} from '../providers.js';
import {Workflow} from '../workflow.js';
const csv='employee_id,first_name,last_name,email,department,status\n1001,Alex,Rivera,alex@example.test,Operations,active';
async function use(fn){const db=new DatabaseSync(':memory:');const p=new DemoProvider(db);p.mode='keycloak';let sent=0;p.credentials=async()=>[];p.sendEnrollment=async()=>{sent++;};const flow=new Workflow(db,p);try{await fn(flow,p,()=>sent);}finally{db.close();}}
async function apply(flow){const b=await flow.preview(csv);return flow.execute(b.id,'APPLY');}

test('new employee is provisioned before welcome email and repeat imports do not resend',()=>use(async(flow,p,count)=>{
 p.sendEnrollment=async()=>{const user=await p.read({employee_id:'1001'});assert.equal(user.enabled,true);assert.deepEqual(user.groups,['rf-operations']);p.delivered=(p.delivered||0)+1;};
 const b=await apply(flow);assert.equal(b.status,'complete');assert(b.rows[0].actions.includes('Send welcome email'));
 assert.equal(p.delivered,1);await apply(flow);await flow.execute(b.id,'APPLY');assert.equal(p.delivered,1);
 assert.equal(flow.enrollment.record('1001').status,'sent');
}));

test('existing accounts use an explicit invitation and completed employees never have passwords reset',()=>use(async(flow,p,count)=>{
 await p.create({employee_id:'1001',first_name:'Alex',last_name:'Rivera',email:'alex@example.test'});await p.update({employee_id:'1001'},{enabled:true,groups:['rf-operations']});
 const b=await apply(flow);assert.equal(count(),0);
 await assert.rejects(flow.sendWelcome('1001','yes'),/Confirm/);
 await flow.sendWelcome('1001','SEND');assert.equal(count(),1);
 p.credentials=async()=>[{type:'password'}];await p.update(b.rows[0].desired,{emailVerified:true,requiredActions:[]});
 const info=await flow.enrollment.inspect(b.rows[0].desired,await p.read(b.rows[0].desired));assert.equal(info.state,'enrolled');
 const result=await flow.sendWelcome('1001','SEND');assert.equal(result.sent,false);assert.equal(count(),1);
}));

test('uncertain delivery stops automatic retries; explicit resend recovers the batch',()=>use(async(flow,p)=>{
 p.sendEnrollment=async()=>{throw Error('SMTP response lost');};
 const b=await apply(flow);assert.equal(b.status,'needs_review');assert.equal(flow.enrollment.record('1001').status,'unknown');
 const retry=await flow.execute(b.id,'APPLY');assert.equal(retry.status,'needs_review');assert.match(retry.rows[0].error,/delivery is uncertain/);
 await assert.rejects(flow.sendWelcome('1001','SEND'),/Wait one minute/);
 flow.db.prepare('UPDATE enrollments SET attempted_at=?').run('2020-01-01T00:00:00Z');
 p.sendEnrollment=async()=>{};await flow.sendWelcome('1001','SEND');
 assert.equal((await flow.execute(b.id,'APPLY')).status,'complete');
}));

test('disabled, terminated, unknown, and unmanaged identities cannot be invited',()=>use(async(flow,p,count)=>{
 const b=await apply(flow),r=b.rows[0].desired;
 await p.update(r,{enabled:false});await assert.rejects(flow.sendWelcome('1001','SEND'),/active, enabled/);
 await p.update(r,{enabled:true,attributes:{}});await assert.rejects(flow.sendWelcome('1001','SEND'),/active, enabled/);
 await assert.rejects(flow.sendWelcome('missing','SEND'),/not found/);assert.equal(count(),1);
}));

test('email address changes require fresh review rather than sending a stale invitation',()=>use(async(flow,p)=>{
 const b=await apply(flow);await p.update(b.rows[0].desired,{email:'someone-else@example.test'});
 await assert.rejects(flow.sendWelcome('1001','SEND'),/email changed/);
}));

test('demo mode never sends email',async()=>{
 const db=new DatabaseSync(':memory:');try{const flow=new Workflow(db,new DemoProvider(db));await apply(flow);await assert.rejects(flow.sendWelcome('1001','SEND'),/Connect Keycloak/);}finally{db.close();}
});
