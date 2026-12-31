# Showing the Keycloak integration

Start with `npm run keycloak`, then restart RosterFlow with `npm start`. Keep RosterFlow and the Keycloak admin console open side by side.

## Confirm the connection

In RosterFlow, open **Connection** and click **Check connection**. It should say **Keycloak connected · rosterflow realm**. This check authenticates the worker service account and reads the realm's department groups. It also reads the current account state for employees in recent imports.

Click **Open Keycloak users**. Log in as `rosterflow-admin` using `RF_BOOTSTRAP_PASSWORD` from your local `.env`. The realm should be `rosterflow`, not `master`. Don't include your password or `.env` in a recording.

## Create accounts

On **Import roster**, expand **Try a sample roster** and choose **New hires** and preview it. On a new realm, it proposes three accounts. Review and approve the batch.

In Keycloak, refresh Users. You should find:

| Username | Enabled | Group |
| --- | --- | --- |
| employee-1001 | Yes | rf-operations |
| employee-1002 | Yes | rf-engineering |
| employee-1003 | Yes | rf-finance |

Open an account to inspect its group membership. These are actual Keycloak accounts. RosterFlow calls the Admin REST API from its Node server; the browser never receives the worker secret.

If the realm already contains these users from an earlier run, the preview shows their actual differences instead of assuming a clean starting point.

## Repeat the import

Preview the onboarding sample again. All employees should show **No changes**. This demonstrates that importing the same roster twice does not create duplicate accounts or repeat completed changes.

## Transfer and offboard

Choose **Transfers & departures** under **Try a sample roster**, preview, and approve it. Check both the RosterFlow account table and Keycloak:

- Alex (`employee-1001`) is disabled and has no managed department group.
- Morgan (`employee-1002`) belongs to `rf-operations` instead of `rf-engineering`.
- Jordan (`employee-1003`) stays in `rf-finance`.

The account table is a fresh provider read, separate from the execution audit. You can also edit an account directly in Keycloak and click **Check connection** to see its current enabled state in RosterFlow.

## Show a failed connection

Run `docker compose stop`, then open **Connection** and click **Check connection**. RosterFlow should report Keycloak unavailable and clear the account results. It must not show simulated accounts as a successful live connection.

Run `docker compose up -d`, wait for Keycloak to start, and check again. If you tried executing during the outage, inspect the batch errors before approving a retry.

## Describe the project accurately

A useful description after completing the walkthrough is:

> A CSV-driven onboarding and offboarding tool that provisions users in a local Keycloak realm, reconciles department groups, and verifies each change. It includes previews, operator approval, audit history, and recovery from partial API failures.

It is a local integration project. Separate approver authentication, account enrollment, and downstream application access are still outside its current scope.

The real-container walkthrough needs to be completed on a machine with Docker; the automated connector tests use an HTTP test server. Record the results you observe rather than treating the tests as proof that the container setup has already been verified.

## Employee enrollment

New accounts now receive welcome emails in the [local inbox](http://127.0.0.1:8025). To show password setup and employee sign-in, follow the [enrollment walkthrough](enrollment.md). Use a private window for the employee session and keep the IT workbench in your regular window.
