import { spawnSync } from 'node:child_process';

function detail(result) {
  return String(result.stderr || result.stdout || '').trim().slice(-2000);
}

export function checkDocker(run = spawnSync) {
  const options = {encoding: 'utf8', timeout: 20000, maxBuffer: 1024 * 1024};
  const info = run('docker', ['info', '--format', '{{json .}}'], options);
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
  const compose = run('docker', ['compose', 'version', '--short'], options);
  if (compose.error || compose.status !== 0) {
    throw Error(`Docker is running, but Docker Compose is unavailable. Check that Docker Desktop includes the Compose plugin.\n\n${compose.error?.message || detail(compose) || 'docker compose version failed'}`);
  }
  return {version: server.ServerVersion, os: server.OSType};
}
