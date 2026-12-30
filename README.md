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

The page starts with three sample employees. Preview the roster, review the changes, then type `APPLY` to run it. Importing the same roster again should show no changes. The transfer/departure sample moves Morgan to Operations and disables Alex's account.

Demo accounts and batch history are saved in `rosterflow-demo.db` between restarts. The header shows which mode is running.

## Using Keycloak

With Docker running:

```sh
node configure.js
docker compose up -d
```

Wait for [Keycloak](http://127.0.0.1:8080) to open, then run:

```sh
npm run setup
```

Change `RF_MODE=demo` to `RF_MODE=keycloak` in `.env` and restart the app. Setup creates a local `rosterflow` realm, department groups, and a worker service account.

See [Keycloak setup](docs/keycloak.md) for credentials, permissions, and troubleshooting. Generated secrets and database files are excluded from Git.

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

The 15 tests cover CSV validation, approvals, repeat imports, transfers, offboarding, partial failures, recovery, persistence, the local HTTP API, and the Keycloak adapter. Adapter tests use a local HTTP test server.

A real Keycloak container and the browser layout have not been verified yet. The next check is to run both sample rosters against the local realm and confirm the account and group changes in Keycloak.

## Current limits

This is a local development app. Approval comes from the person running it; separate requester and approver accounts are not implemented. Run one server process per database.

Offboarding disables the Keycloak account, requests session logout, and removes managed department groups. It does not remove unrelated roles or guarantee that downstream apps immediately reject existing access tokens. New accounts also need a separate password or enrollment flow before employees can sign in.

The audit history is stored in SQLite and is not tamper-proof. External API calls cannot be rolled back as a single transaction, so partial failures need review before retrying.
