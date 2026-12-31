import {spawnSync,spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {dirname} from 'node:path';

process.chdir(dirname(fileURLToPath(import.meta.url)));
if(Number(process.versions.node.split('.')[0])<24){
  console.error('RosterFlow needs Node.js 24 or newer. Install it, then run this command again.');process.exit(1);
}
console.log('Preparing Keycloak and the local email inbox. Existing data will be kept.\n');
const setup=spawnSync(process.execPath,['start-keycloak.js'],{stdio:'inherit'});
if(setup.error||setup.status!==0){console.error('\nSetup stopped. Fix the message above, then run npm run try again.');process.exit(1);}
console.log('\nOpen RosterFlow: http://127.0.0.1:3000');
console.log('Test emails:     http://127.0.0.1:8025');
console.log('Press Ctrl+C to stop the app. Your accounts and history will be kept.\n');
const app=spawn(process.execPath,['--env-file=.env','server.js'],{stdio:'inherit'});
process.on('SIGINT',()=>app.kill('SIGINT'));
process.on('SIGTERM',()=>app.kill('SIGTERM'));
app.on('error',error=>{console.error(error.message);process.exitCode=1;});
app.on('exit',code=>{process.exitCode=code||0;});
