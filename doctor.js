import {checkDocker} from './docker-check.js';
import {existsSync,readFileSync} from 'node:fs';
import {dirname,join} from 'node:path';
import {fileURLToPath} from 'node:url';

const root=dirname(fileURLToPath(import.meta.url));
let failed=false;
function report(ok,label,detail){console.log(`${ok?'OK':'CHECK'}  ${label}: ${detail}`);if(!ok)failed=true;}
report(Number(process.versions.node.split('.')[0])>=24,'Node.js',process.versions.node);
try{const docker=checkDocker();report(true,'Docker',`${docker.version}, Linux engine and Compose available`);}catch(error){report(false,'Docker',error.message);}
const envFile=join(root,'.env');
report(existsSync(envFile),'Local configuration',existsSync(envFile)?'.env exists; values are not displayed':'Run npm run try to create .env');
console.log('INFO  Slack: '+(existsSync(envFile)&&/^SLACK_WEBHOOK_URL=https:\/\/hooks\.slack\.com\/services\//m.test(readFileSync(envFile,'utf8'))?'webhook configured; delivery is checked in the app':'optional; connect your own test workspace when ready'));
for(const [label,url] of [['Keycloak','http://127.0.0.1:8080/realms/rosterflow/.well-known/openid-configuration'],['Email inbox','http://127.0.0.1:8025/'],['RosterFlow','http://127.0.0.1:3000/']]){
  try{const response=await fetch(url,{signal:AbortSignal.timeout(3000),redirect:'error'});report(response.ok,label,response.ok?'responding':`HTTP ${response.status}`);}catch{report(false,label,'not responding; run npm run try');}
}
process.exitCode=failed?1:0;
