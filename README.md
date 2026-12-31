# RosterFlow

A local IT automation project for onboarding employees, changing department access, and offboarding accounts. Import a CSV, review the plan, and approve it. RosterFlow applies the changes in Keycloak can send batch results to a real Slack channel, and creates Jira follow-ups when provisioning needs review.

New employees receive a welcome email in a local test inbox. They follow a Keycloak link to verify their address, choose a password, and sign in. Passwords never pass through RosterFlow.

## Try it on your computer

Install [Node.js 24 or newer](https://nodejs.org/) and [Docker Desktop](https://www.docker.com/products/docker-desktop/). Start Docker Desktop and wait for its Linux engine to be ready.

Download this repository with **Code → Download ZIP**, extract it, and open a terminal in the folder containing `package.json`. Or use Git:

```sh
git clone https://github.com/cgreen333/RosterFlow.git
cd RosterFlow
```

Run:

```sh
npm run try
```

The launcher generates local secrets if needed, starts Keycloak and Mailpit, prepares the realm and worker account, and starts RosterFlow. The first run downloads container images and can take a few minutes. Existing accounts, credentials, and history are kept on later runs.

Open [RosterFlow](http://127.0.0.1:3000). On Windows, you can also double-click `start-windows.cmd` after extracting the project. There are no npm dependencies to install and no hosting account is needed.

## Five-minute walkthrough

1. In **Import roster**, expand **Try a sample roster** and choose **Email enrollment**.
2. Preview Jamie's account and group changes, type `APPLY`, then approve them.
3. Open [Mailpit](http://127.0.0.1:8025) and find Jamie's welcome email. It is captured locally, not delivered to an outside mailbox.
4. Open the email's setup link in a private browser window. Verify the address and choose a password of at least 12 characters.
5. Sign in at the [employee account page](http://127.0.0.1:8080/realms/rosterflow/account/) as `employee-2001`. Refresh Employees in RosterFlow to check enrollment status.
6. Connect your own Slack test channel using the [Slack guide](docs/slack.md), then run a batch and check the notification and delivery record.

Importing the same roster again should propose no changes. The other samples demonstrate three new hires, a department transfer, and a departure. The [full walkthrough](docs/try-it.md) includes verification and recovery exercises.

## Tools and scope

| Tool | What the project actually does |
| --- | --- |
| Keycloak | Creates real local users, reconciles department groups, disables accounts, sends enrollment links, and handles employee sign-in |
| Slack | Posts summaries to an authorized test channel through an incoming webhook, tracks delivery, and supports manual retries |
| Jira Cloud | Creates a task for a batch that needs review, links it in the app, and updates the same task after recovery |
| Mailpit | Captures the actual SMTP messages from Keycloak so enrollment can be tested without an email provider |
| Node.js and SQLite | Run the local UI/API and persist batches, audit events, and delivery state |
| Docker Compose | Starts the local identity provider and mail inbox |

Slack and Jira are platforms named in the Serval Automation Engineer posting. ServiceNow is not implemented here. Keycloak demonstrates identity and provisioning concepts without requiring access to a company tenant.

## Stopping and restarting

Press Ctrl+C to stop RosterFlow. Its database files and Docker volumes keep the data. Use `npm run try` to start again, or `npm start` if the services are already running.

To stop the containers too, use Docker Desktop or run `docker compose stop`. Do not delete the volumes unless you intend to erase your test accounts and inbox.

The Keycloak admin console is at http://127.0.0.1:8080/admin/. The username is `rosterflow-admin`; the password is the value of `RF_BOOTSTRAP_PASSWORD` in your generated `.env` file. Keep that file private.

## Troubleshooting

```sh
npm run doctor
```

This checks Node, Docker/Compose, local configuration, and the three local services. It does not display secrets or send a Slack message. The launcher also checks the standard Docker Desktop install locations on Windows when `docker` is missing from PATH.

A missing Slack webhook is optional: Keycloak, enrollment, and the rest of the walkthrough still work. A real Slack delivery requires your own workspace/app authorization. See [Keycloak setup](docs/keycloak.md) for startup errors.

## CSV format

```csv
employee_id,first_name,last_name,email,department,status
1001,Alex,Rivera,alex@example.test,Operations,active
```

Use the exact header. Departments are `Operations`, `Engineering`, or `Finance`; status is `active` or `terminated`. IDs remain stable when names or emails change. Imports are limited to 100 employees and 64 KB.

Missing rows never disable an account. Transfers replace managed department groups and preserve unrelated groups. Only accounts carrying RosterFlow's ownership attributes can be changed.

## Tests and limits

Run `npm test`. The 52 tests cover policy checks, CSV parsing, approval, repeated imports, transfers, offboarding, enrollment, notification recovery, Jira reconciliation and HTTP confirmation, persistence, chart counts, and UI interactions. External APIs use test doubles. The full Docker/browser/Slack/Jira walkthrough still needs verification on a machine with those services; test success alone does not prove live delivery or sign-in.

The app is intended for one local operator using fictional data. It has no multi-user admin authentication. Use one process per database and keep it on your computer.

Offboarding disables Keycloak access and requests session logout, but does not guarantee immediate invalidation of every downstream access token. External API calls cannot be rolled back as one transaction, and the SQLite audit is not tamper-proof. Uncertain email or Slack delivery requires review before retrying.

Connect Jira with the [Jira setup guide](docs/jira.md). This is optional and uses your own test site; the local account workflow works without it.

More detail: [Jira](docs/jira.md) · [Enrollment](docs/enrollment.md) · [Slack](docs/slack.md) · [Keycloak](docs/keycloak.md)
