import {test} from 'node:test';
import assert from 'node:assert/strict';
import {checkDocker} from '../docker-check.js';
const healthy={status:0,stdout:JSON.stringify({ServerVersion:'test-version',OSType:'linux'})};

test('missing Docker CLI explains PATH and terminal restart',()=>{
 assert.throws(()=>checkDocker(()=>({error:{code:'ENOENT'}})),/command was not found.*close and reopen the terminal/);
});
test('engine failure preserves the actual Docker error',()=>{
 assert.throws(()=>checkDocker(()=>({status:1,stderr:'Cannot connect to the Docker daemon: test pipe unavailable'})),/test pipe unavailable/);
});
test('slow engine reports a timeout',()=>{
 assert.throws(()=>checkDocker(()=>({error:{code:'ETIMEDOUT'}})),/20 seconds/);
});
test('Windows container mode is caught before starting Keycloak',()=>{
 assert.throws(()=>checkDocker(()=>({status:0,stdout:JSON.stringify({ServerVersion:'test',OSType:'windows'})})),/Switch Docker Desktop to Linux containers/);
});
test('malformed or incomplete server responses are rejected',()=>{
 assert.throws(()=>checkDocker(()=>({status:0,stdout:'not-json'})),/not valid JSON/);
 assert.throws(()=>checkDocker(()=>({status:0,stdout:'{}'})),/did not report a Linux engine/);
});
test('missing Compose reports the plugin error',()=>{
 let calls=0;
 assert.throws(()=>checkDocker(()=>++calls===1?healthy:{status:1,stderr:'compose is not a docker command'}),/compose is not a docker command/);
});
test('healthy Linux engine and Compose pass the check',()=>{
 const calls=[];
 const result=checkDocker((command,args,options)=>{calls.push({command,args,options});return calls.length===1?healthy:{status:0,stdout:'test-compose'};});
 assert.deepEqual(result,{version:'test-version',os:'linux',command:'docker'});
 assert.deepEqual(calls[1].args,['compose','version','--short']);
 assert.equal(calls[0].options.timeout,20000);
});

test('Windows finds Docker Desktop outside PATH and uses that executable for Compose',()=>{
 const binary='C:\\Users\\test\\AppData\\Local\\Programs\\DockerDesktop\\resources\\bin\\docker.exe';
 const commands=[];
 const result=checkDocker((command,args)=>{
  commands.push(command);
  if(command==='docker')return {error:{code:'ENOENT'}};
  return args[0]==='info'?healthy:{status:0,stdout:'compose'};
 },{platform:'win32',env:{LOCALAPPDATA:'C:\\Users\\test\\AppData\\Local'},exists:path=>path===binary});
 assert.equal(result.command,binary);assert.deepEqual(commands,['docker',binary,binary]);
});
