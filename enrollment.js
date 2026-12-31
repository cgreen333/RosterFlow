import { owned } from './providers.js';

export class Enrollment {
  constructor(db, provider) {
    this.db = db;
    this.provider = provider;
    this.busy = new Set();
    db.exec(`CREATE TABLE IF NOT EXISTS enrollments (
      employee_id TEXT PRIMARY KEY, user_id TEXT NOT NULL, email TEXT NOT NULL,
      status TEXT NOT NULL, attempted_at TEXT NOT NULL, sent_at TEXT
    )`);
  }

  record(id) {return this.db.prepare('SELECT * FROM enrollments WHERE employee_id=?').get(id);}

  async inspect(employee, user) {
    if (!owned(user, employee)) throw Error('Account is not managed by RosterFlow');
    if (!user.enabled) return {state: 'disabled', canSend: false};
    const credentials = await this.provider.credentials(user.id);
    const hasPassword = credentials.some(credential => credential.type === 'password');
    if (hasPassword) {
      return {state: user.emailVerified && !(user.requiredActions || []).length ? 'enrolled' : 'actions_pending', canSend: false};
    }
    const record = this.record(employee.employee_id);
    return {
      state: record?.status === 'sent' ? 'invited' : record ? 'delivery_unknown' : 'not_invited',
      canSend: true,
      sentAt: record?.sent_at || null,
    };
  }

  async send(employee, {manual = false} = {}) {
    const id = employee.employee_id;
    if (this.busy.has(id)) throw Error('An enrollment email is already being sent');
    this.busy.add(id);
    try {
      const user = await this.provider.read(employee);
      if (employee.status !== 'active' || !owned(user, employee) || !user.enabled) {
        throw Error('Only active, enabled RosterFlow accounts can be enrolled');
      }
      if (user.email !== employee.email) throw Error('The account email changed. Create a fresh roster preview before sending an invitation.');
      const info = await this.inspect(employee, user);
      // An invitation is for initial enrollment, never a password reset for an existing employee.
      if (!info.canSend) return {state: info.state, sent: false};
      const previous = this.record(id);
      if (!manual && previous) {
        if (previous.user_id !== user.id || previous.email !== user.email) throw Error('Enrollment identity changed. Review the account before sending another invitation.');
        if (previous.status === 'sent') return {state: 'invited', sent: false};
        throw Error('Email delivery is uncertain. Check the inbox, then explicitly send another welcome email if needed.');
      }
      if (manual && previous && Date.now() - Date.parse(previous.attempted_at) < 60000) {
        throw Error('Wait one minute before sending another enrollment email');
      }
      const now = new Date().toISOString();
      this.db.prepare(`INSERT INTO enrollments VALUES(?,?,?,?,?,NULL)
        ON CONFLICT(employee_id) DO UPDATE SET user_id=excluded.user_id,email=excluded.email,
        status=excluded.status,attempted_at=excluded.attempted_at,sent_at=NULL`).run(id,user.id,user.email,'sending',now);
      try {
        await this.provider.sendEnrollment(user.id);
      } catch (error) {
        this.db.prepare("UPDATE enrollments SET status='unknown' WHERE employee_id=?").run(id);
        throw Error('Welcome email was not confirmed. Check the local inbox before resending. ' + error.message);
      }
      this.db.prepare("UPDATE enrollments SET status='sent',sent_at=? WHERE employee_id=?").run(new Date().toISOString(),id);
      return {state: 'invited', sent: true};
    } finally {this.busy.delete(id);}
  }
}
