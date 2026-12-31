import { managedGroups, owned, username } from './providers.js';

export async function inspectConnection(flow) {
  const provider = flow.provider;
  const result = {
    mode: provider.mode,
    connected: false,
    checkedAt: new Date().toISOString(),
    realm: provider.mode === 'keycloak' ? provider.realm : null,
    adminUrl: provider.mode === 'keycloak' ? `${provider.url}/admin/master/console/#/${provider.realm}/users` : null,
    mailUrl: provider.mode === 'keycloak' ? 'http://127.0.0.1:8025' : null,
    signInUrl: provider.mode === 'keycloak' ? `${provider.url}/realms/${provider.realm}/account/` : null,
    groups: [],
    employees: [],
  };
  try {
    const groups = await provider.groups();
    result.groups = managedGroups.map(name => ({name, present: groups.filter(g => g.name === name).length === 1}));
    if (result.groups.some(g => !g.present)) throw Error('Department groups are missing. Run npm run keycloak to finish setup.');
    const employees = new Map();
    for (const batch of flow.list()) {
      if (batch.mode !== provider.mode) continue;
      for (const row of batch.rows) {
        if (!employees.has(row.desired.employee_id)) employees.set(row.desired.employee_id, row.desired);
      }
    }
    // Read the provider again so this table shows accounts, not cached batch results.
    for (const employee of [...employees.values()].slice(0, 100)) {
      const user = await provider.read(employee);
      if (!user || !owned(user, employee)) continue;
      result.employees.push({employeeId: employee.employee_id, username: username(employee), name: `${user.firstName} ${user.lastName}`, enabled: user.enabled, email: user.email, groups: user.groups.filter(g => managedGroups.includes(g)), enrollment: flow.enrollment ? await flow.enrollment.inspect(employee,user) : null});
    }
    result.connected = true;
  } catch (error) {
    result.error = error.message;
  }
  return result;
}
