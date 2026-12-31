# Try RosterFlow as an IT administrator

This walkthrough uses real local Keycloak accounts and real emails captured by Mailpit. Slack is optional and uses your own authorized test channel. There are no cloud hosting steps or paid APIs in this walkthrough.

## Start

With Node.js 24+ installed and Docker Desktop running, use `npm run try` in the project folder. On Windows, double-clicking `start-windows.cmd` does the same thing. Keep the terminal open while using the app.

The first run creates a private `.env`, downloads the containers, sets up the `rosterflow` realm, and starts the app. Later runs keep existing data. If something fails, read the error or run `npm run doctor`.

## Provision and enroll

In RosterFlow, choose **Import roster → Try a sample roster → Email enrollment**. Jamie's stable ID is `2001` and Keycloak username is `employee-2001`.

Review and apply the changes. Open the email inbox at http://127.0.0.1:8025, copy the welcome link into a private window, and complete Keycloak's email verification and password setup. Sign out and back in to the employee account page to confirm the password works. Back in RosterFlow, refresh Employees to see setup status.

If Jamie already exists, the import shows current differences instead of creating a duplicate. Existing enabled accounts without a password have an explicit welcome-email action. Completed accounts are not reset by enrollment.

## Reconcile the roster

Load **New hires** and apply it. Repeat the preview: no account changes should remain. Open Keycloak and inspect the users and group memberships directly.

Load **Transfers & departures**. The preview should show Alex being disabled and Morgan moving from Engineering to Operations. Apply it and check both Keycloak and the RosterFlow account table. An omitted employee is never treated as a departure.

## Notify a real Slack channel

Follow [Slack setup](slack.md) to create an app and authorize an incoming webhook for a test channel you control. Put the URL in `.env` as `SLACK_WEBHOOK_URL`, restart RosterFlow, and run a batch.

Check the actual channel and the delivery list under Connection. A configured webhook is not proof of delivery; look for the message and `sent` status. RosterFlow sends counts and a batch ID, not employee credentials or enrollment links.

The integration uses outbound HTTPS, so a local computer can notify Slack without a publicly hosted app or incoming network tunnel. This is a notification integration, not Slack user provisioning or interactive approval.

## Track follow-ups in Jira

Connect your own Jira test project using the [Jira guide](jira.md). A batch that finishes with employee failures creates a task automatically. The Connection page shows its link and sync status. Fix the provisioning problem and retry the batch; RosterFlow updates that task with the recovered result. Closing the task remains an admin decision.

## Recover from a failure

Stop Mailpit in Docker Desktop and provision a fresh fictional employee. The account may be created while its welcome email fails. Check the error and actual account state. Start Mailpit again, check whether a message arrived, then explicitly resend if needed and approve the batch retry.

A Slack delivery failure is separate from provisioning. Check the channel before retrying an uncertain send; the API can accept a message even when the response is lost.

## Share the project

Share the repository and this guide. Each person runs their own local realm, inbox, database, and optional Slack connection. Never share `.env`, database files, or an archive containing your private test state. Share a recording using fictional data if the viewer does not want to install the tools.

The project currently has no cloud deployment requirement. The installable local integration and its failure/recovery behavior are the portfolio demonstration.
