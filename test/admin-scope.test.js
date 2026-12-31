import {test} from 'node:test';
import assert from 'node:assert/strict';
import {ensureAdminApiScope} from '../keycloak-scope.js';
import {KeycloakProvider} from '../providers.js';

const scope={id:'scope-admin-api',name:'kc-admin-api'};
function realm({assigned=false,missing=false,deny=false}={}) {
  const calls=[];
  return {calls,admin:async(path,method='GET')=>{
    calls.push({path,method});
    if(path==='/realms/rosterflow/client-scopes')return missing?[]:[scope];
    if(method==='PUT') {if(deny)throw Error('Setup PUT failed (403)');assigned=true;return null;}
    return assigned?[scope]:[];
  }};
}

test('setup assigns the built-in admin scope to an existing worker without replacing other scopes',async()=>{
 const r=realm();await ensureAdminApiScope(r.admin,'worker-id');
 assert.deepEqual(r.calls.filter(c=>c.method==='PUT'),[{path:'/realms/rosterflow/clients/worker-id/default-client-scopes/scope-admin-api',method:'PUT'}]);
 await ensureAdminApiScope(r.admin,'worker-id');
 assert.equal(r.calls.filter(c=>c.method==='PUT').length,1);
});

test('missing scope or insufficient setup permissions fail instead of weakening validation',async()=>{
 await assert.rejects(ensureAdminApiScope(realm({missing:true}).admin,'worker'),/missing its built-in/);
 await assert.rejects(ensureAdminApiScope(realm({deny:true}).admin,'worker'),/403/);
});

test('worker can authenticate but its Admin API request fails until setup assigns the scope',async()=>{
 let assigned=false;
 const tokens=new Map();let counter=0;
 const provider=new KeycloakProvider({secret:'fake-secret',fetcher:async(url,options)=>{
   if(url.endsWith('/token')) {
     const token='test-token-'+(++counter);tokens.set(token,assigned);
     return new Response(JSON.stringify({access_token:token,expires_in:60}),{status:200});
   }
   const allowed=tokens.get(options.headers.Authorization.replace('Bearer ',''));
   return new Response(JSON.stringify(allowed?[]:{error:'unauthorized'}),{status:allowed?200:401});
 }});
 await assert.rejects(provider.groups(),/401.*kc-admin-api/);
 await ensureAdminApiScope(async(path,method='GET')=>{
   if(path==='/realms/rosterflow/client-scopes')return [scope];
   if(method==='PUT'){assigned=true;return null;}
   return [];
 },'worker-id');
 assert.deepEqual(await provider.groups(),[]);
 assert.equal(counter,2);
});
