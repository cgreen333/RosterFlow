# RosterFlow

Import an employee roster, review the account changes, and apply them to Keycloak. RosterFlow handles new hires, department transfers, and departures, with a record of what succeeded and what needs another attempt.

It runs locally with Node.js and SQLite. Demo mode works without a Keycloak server.

## Run locally

Requires Node.js 24 or newer.

```sh
git clone https://github.com/cgreen333/RosterFlow.git
cd RosterFlow
npm start
```

Open [localhost:3000](http://127.0.0.1:3000). There are no packages to install.

The Import roster page starts with three sample employees. CSV editing and sample rosters are available in expandable sections. Preview the roster, review the changes, then type `APPLY` to run it. Importing the same roster again should show no changes. The transfer/departure sample moves Morgan to Operations and disables Alex's account.

Demo accounts and batch history are saved in `rosterflow-demo.db` between restarts. The header shows which mode is running.

## Using Keycloak

With Docker Desktop running:

```sh
npm run keycloak
```

This starts the container, waits for Keycloak, creates the local realm and worker account, and changes `.env` to use Keycloak. Stop any running RosterFlow process with Ctrl+C, then run `npm start` again.

The **Identity connection** panel should say **Keycloak connected · rosterflow realm**. Its account table reads directly from Keycloak. The **Open Keycloak users** link opens the same realm in the admin console, so you can verify each change there too.

New accounts also receive a welcome email through the local Mailpit inbox. Employees verify their email and choose a password in Keycloak. For a full admin-to-employee test, follow [Enrollment](docs/enrollment.md).

See [Keycloak setup](docs/keycloak.md) for credentials and troubleshooting, or follow the [demo walkthrough](docs/demo.md). Generated secrets and database files are excluded from Git.

## Roster format

```csv
employee_id,first_name,last_name,email,department,status
1001,Alex,Rivera,alex@example.test,Operations,active
```

Use the exact header above. Employee IDs stay the same when names or email addresses change. Supported departments are `Operations`, `Engineering`, and `Finance`; status is `active` or `terminated`. Imports are limited to 100 employees and 64 KB.

Leaving someone out of a CSV does nothing to their account. Offboarding requires an explicit `terminated` row. Department transfers replace RosterFlow's department group and preserve unrelated memberships. The app only changes accounts it created and can identify through its ownership attributes.

## Failed imports

Each employee has a separate result. If an operation fails, inspect the error and audit history, fix the cause, and approve a retry. The retry checks the current account state and skips employees that already finished. A preview becomes invalid after one hour; account changes made before its first execution also require a fresh preview.

## Tests

```sh
npm test
```

The 44 tests cover CSV validation, approvals, repeat imports, transfers, offboarding, partial failures, recovery, persistence, the local HTTP API, and the Keycloak adapter. Adapter tests use a local HTTP test server.

A real Keycloak container and the browser layout have not been verified yet. The next check is to run both sample rosters against the local realm and confirm the account and group changes in Keycloak.

## Current limits

This is a local development app. Approval comes from the person running it; separate requester and approver accounts are not implemented. Run one server process per database.

Offboarding disables the Keycloak account, requests session logout, and removes managed department groups. It does not remove unrelated roles or guarantee that downstream apps immediately reject existing access tokens. Welcome emails are captured locally in Mailpit. Real mailbox delivery needs a separately configured SMTP service.

The audit history is stored in SQLite and is not tamper-proof. External API calls cannot be rolled back as a single transaction, so partial failures need review before retrying.

## Workspace

- **Import roster:** upload or edit a CSV, preview the plan, then approve it. A four-step indicator follows the import through enrollment.
- **Employees:** search accounts from recent imports, filter by account or enrollment status, and send welcome emails. Counts use the current provider response.
- **Activity:** open previous batches to review their results, retry failures, or inspect the execution log.
- **Connection:** check Keycloak and find the local setup instructions.

The UI test exercises navigation, approval confirmation, edited-roster invalidation, employee filters, email actions, and failed refreshes with a DOM test double. It does not replace a rendered browser check.

The Employees page includes an enrollment ring, managed-department bars, and an enabled/disabled account breakdown. All charts use the current provider snapshot of recent imports. Legend buttons filter the directory; chart totals remain tied to the full snapshot. There is no historical enrollment trend because that data is not collected yet.

## Slack and hosting

Connect a real test channel using the [Slack setup guide](docs/slack.md). Batch summaries have persistent delivery status and manual recovery; a notification failure does not undo account changes. The webhook remains server-side in `.env`.

The app is still local. The [deployment notes](docs/deployment.md) describe the private admin hosting requirements and the work needed before publishing a public demo.
