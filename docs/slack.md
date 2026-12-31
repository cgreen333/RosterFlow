# Slack notifications

RosterFlow posts a batch summary after provisioning finishes. It reports the batch ID, provider mode, employee count, and verified/failed counts. It does not send employee names, email addresses, passwords, error details, or enrollment links.

## Connect your workspace

1. Use a Slack workspace and test channel you control, such as `rosterflow-alerts`.
2. Open https://api.slack.com/apps and create an app for that workspace.
3. Enable **Incoming Webhooks**.
4. Choose **Add New Webhook to Workspace** and authorize the test channel. Your workspace may require an administrator to approve the app.
5. Copy the webhook URL into your local `.env`:

```text
SLACK_WEBHOOK_URL=your-secret-webhook-url
```

Replace the value with the URL Slack generated. Do not paste it in chat, commit it, put it in the browser code, or show it in a recording. Slack treats that URL as a credential.

Stop RosterFlow with Ctrl+C, run `git pull`, then `npm start`. Under **Connection → Slack**, configuration should be detected. That confirms local configuration, not message delivery.

## Test the integration

Run a sample roster batch. Use a new employee ID if you want to demonstrate account creation. Slack should receive a summary, and the delivery list should show `sent` after Slack returns `ok`.

Try a failed batch too, such as stopping Keycloak after preview and before account operations. Per-employee failures produce an attention-needed batch summary. Failures before execution reaches account processing can still fail the HTTP request before a summary is queued.

A Slack outage does not change the provisioning result. Check the delivery list separately from account results. Reopening an already completed batch does not resend the same notification. A later provisioning retry with different row outcomes or attempt counts generates a new summary.

## Delivery states

- `sent`: Slack accepted the notification.
- `failed`: Slack returned an error. Review the app, channel, and credential configuration.
- `rate_limited`: wait for the retry time, refresh the list, and retry.
- `unknown` or interrupted `sending`: check the channel before deciding to resend. A lost response can leave delivery uncertain.

Retries require an explicit operator action. Delivery records persist in SQLite. This prevents a normal repeat execution from posting another message, but cannot guarantee exactly-once delivery if Slack accepts a message and the process stops before saving confirmation.

This version sends notifications through an incoming webhook. It does not create Slack user accounts, approve requests from Slack, or implement multi-workspace OAuth installation.

Reference: https://docs.slack.dev/messaging/sending-messages-using-incoming-webhooks/
