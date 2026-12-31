import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import { checkDocker } from './docker-check.js';

function run(command, args, message) {
  const result = spawnSync(command, args, {stdio: 'inherit', timeout: 180000});
  if (result.error || result.status !== 0) throw Error(message);
}

try {
  const docker = checkDocker();
  console.log(`Docker ${docker.version} · Linux engine ready`);
  if (!existsSync('.env')) run(process.execPath, ['configure.js'], 'Could not create .env.');
  run(docker.command, ['compose', 'up', '-d'], 'Could not start Keycloak. Check docker compose logs keycloak.');
  console.log('Waiting for Keycloak…');
  let ready = false;
  for (let attempt = 0; attempt < 60; attempt++) {
    try {
      const res = await fetch('http://127.0.0.1:8080/realms/master/.well-known/openid-configuration', {signal: AbortSignal.timeout(2000), redirect: 'error'});
      if (res.ok) {ready = true; break;}
    } catch {}
    await delay(2000);
  }
  if (!ready) throw Error('Keycloak is still starting. Check docker compose logs keycloak, then try again.');
  run(process.execPath, ['--env-file=.env', 'setup.js'], 'Realm setup failed. Check the message above; existing credentials were not reset.');
  let env = readFileSync('.env', 'utf8');
  env = /^RF_MODE=.*$/m.test(env) ? env.replace(/^RF_MODE=.*$/m, 'RF_MODE=keycloak') : env + '\nRF_MODE=keycloak\n';
  writeFileSync('.env', env, {mode: 0o600});
  console.log('\nConnected. Stop RosterFlow with Ctrl+C, then run npm start again.');
  console.log('Open http://127.0.0.1:3000 and look for Keycloak connected.');
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
