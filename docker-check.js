import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { win32 } from 'node:path';

function detail(result) {
  return String(result.stderr || result.stdout || '').trim().slice(-2000);
}

export function checkDocker(run = spawnSync, {platform=process.platform,env=process.env,exists=existsSync}={}) {
  const options = {encoding: 'utf8', timeout: 20000, maxBuffer: 1024 * 1024};
  let command='docker';
  let info = run(command, ['info', '--format', '{{json .}}'], options);
  if(info.error?.code==='ENOENT' && platform==='win32'){
    const candidates=[];
    if(env.LOCALAPPDATA)candidates.push(win32.join(env.LOCALAPPDATA,'Programs','DockerDesktop','resources','bin','docker.exe'));
    if(env.ProgramFiles)candidates.push(win32.join(env.ProgramFiles,'Docker','Docker','resources','bin','docker.exe'));
    const installed=candidates.find(path=>exists(path));
    if(installed){command=installed;info=run(command,['info','--format','{{json .}}'],options);}
  }
  if (info.error?.code === 'ENOENT') {
    throw Error('The docker command was not found in this terminal. If Docker Desktop is installed, close and reopen the terminal so it picks up PATH, then try again. Otherwise install Docker Desktop first.');
  }
  if (info.error?.code === 'ETIMEDOUT') {
    throw Error('Docker did not respond within 20 seconds. Open Docker Desktop and check whether its engine has finished starting.');
  }
  if (info.error) throw Error(`Could not run Docker: ${info.error.message}`);
  if (info.status !== 0) {
    throw Error(`Docker is installed, but this terminal cannot reach a working engine. Check the engine status in Docker Desktop. If it is running, inspect docker context show and any DOCKER_HOST setting.\n\nDocker reported:\n${detail(info) || `Exited with code ${info.status}`}`);
  }
  let server;
  try {server = JSON.parse(info.stdout);} catch {
    throw Error('Docker responded, but its server information was not valid JSON. Run docker info directly to inspect the response.');
  }
  if (server.OSType === 'windows') {
    throw Error('Docker is using Windows containers. Switch Docker Desktop to Linux containers before starting Keycloak.');
  }
  if (server.OSType !== 'linux' || !server.ServerVersion) {
    throw Error('Docker did not report a Linux engine and server version. Run docker info directly and check its server section.');
  }
  const compose = run(command, ['compose', 'version', '--short'], options);
  if (compose.error || compose.status !== 0) {
    throw Error(`Docker is running, but Docker Compose is unavailable. Check that Docker Desktop includes the Compose plugin.\n\n${compose.error?.message || detail(compose) || 'docker compose version failed'}`);
  }
  return {version: server.ServerVersion, os: server.OSType, command};
}
