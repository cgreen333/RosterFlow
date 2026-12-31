// Custom service accounts need this built-in scope to call the Admin API.
export async function ensureAdminApiScope(admin, clientId) {
  const scopes = await admin('/realms/rosterflow/client-scopes');
  const scope = scopes.find(item => item.name === 'kc-admin-api');
  if (!scope) {
    throw Error('Keycloak is missing its built-in kc-admin-api scope. Check that the container uses the pinned Keycloak version; do not disable the Admin API audience check.');
  }
  const path = `/realms/rosterflow/clients/${encodeURIComponent(clientId)}/default-client-scopes`;
  const assigned = await admin(path);
  if (!assigned.some(item => item.id === scope.id)) {
    await admin(`${path}/${encodeURIComponent(scope.id)}`, 'PUT');
  }
}
