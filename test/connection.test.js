import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {DemoProvider,managedGroups} from '../providers.js';
import {Workflow} from '../workflow.js';
import {inspectConnection} from '../connection.js';
const csv='employee_id,first_name,last_name,email,department,status\n1001,Alex,Rivera,alex@example.test,Operations,active';

test('connection inspector reads current provider state rather than the last successful batch',async()=>{
 const db=new DatabaseSync(':memory:');try{
  const provider=new DemoProvider(db),flow=new Workflow(db,provider);
  const batch=await flow.preview(csv);await flow.execute(batch.id,'APPLY');
  let status=await inspectConnection(flow);
  assert.equal(status.connected,true);assert.equal(status.mode,'demo');assert.equal(status.adminUrl,null);
  assert.equal(status.employees[0].enabled,true);
  await provider.update(batch.rows[0].desired,{enabled:false});
  status=await inspectConnection(flow);
  assert.equal(status.employees[0].enabled,false);
  assert.equal(flow.get(batch.id).status,'complete');
 }finally{db.close();}
});

test('failed live connection has no simulated fallback and exposes no credentials',async()=>{
 const provider={mode:'keycloak',realm:'rosterflow',url:'http://127.0.0.1:8080',secret:'never-return-this',groups:async()=>{throw Error('Keycloak authentication failed (401)');}};
 const status=await inspectConnection({provider,list:()=>[]});
 assert.equal(status.mode,'keycloak');assert.equal(status.connected,false);assert.deepEqual(status.employees,[]);
 assert.match(status.error,/401/);assert(!JSON.stringify(status).includes(provider.secret));
 assert.equal(status.adminUrl,'http://127.0.0.1:8080/admin/master/console/#/rosterflow/users');
});

test('missing groups fail the connection check even when the server responds',async()=>{
 const status=await inspectConnection({provider:{mode:'keycloak',realm:'rosterflow',url:'http://127.0.0.1:8080',groups:async()=>managedGroups.slice(1).map(name=>({name}))},list:()=>[]});
 assert.equal(status.connected,false);assert.match(status.error,/Department groups are missing/);
});
