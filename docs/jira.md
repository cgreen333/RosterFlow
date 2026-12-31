# Jira follow-ups

RosterFlow can create a real Jira Cloud task when a batch finishes with employee failures. The task contains counts, provider mode, and a batch ID. Employee details, error messages, passwords, and enrollment links stay out of Jira.

This is a personal local automation script for your own test site and account. Each person supplies their own configuration. It is not a registered Jira Cloud app; distributing an integration to customers would require a suitable app authentication flow such as OAuth 2.0.

## Connect your test project

1. Create a Jira Cloud test site and a simple project you control. Use a Free plan if offered; this integration needs no paid add-on. Avoid a project with custom required fields for the first test.
2. Note the project key, such as `IT`. Your account needs permission to browse, create, and edit issues there.
3. Create an [Atlassian API token](https://id.atlassian.com/manage-profile/security/api-tokens) for your own account. Use an expiring token. Never put it in Git, a screenshot, or a chat message.
4. Add the following to the `.env` file beside `package.json`, replacing the examples locally:

```dotenv
JIRA_SITE_URL=https://your-site.atlassian.net
JIRA_EMAIL=your-atlassian-account-email
JIRA_API_TOKEN=your-private-api-token
JIRA_PROJECT_KEY=IT
```

Use the site URL without a trailing slash. For a token with scopes, also set `JIRA_CLOUD_ID` to your site's cloud ID and grant the scopes required by the search, create, edit, and create-metadata endpoints. The gateway is `api.atlassian.com/ex/jira/{cloudId}`. You can find the ID at `https://your-site.atlassian.net/_edge/tenant_info` in your browser. A token without scopes uses the site URL directly.

Run this in the project folder:

```sh
npm run jira:check
```

It reads the project's issue types without creating a ticket. Pick a regular Task type from the table and add its numeric ID to `.env`:

```dotenv
JIRA_ISSUE_TYPE_ID=10001
```

The example ID is not universal. Run the check again, restart RosterFlow, then open **Connection → Jira follow-ups**. “Configured” means the settings are present; verify an actual ticket before claiming the integration works.

## Test the whole workflow

Keep Keycloak running. Stop only Mailpit in Docker Desktop, then import a fresh fictional employee with a new ID. The account can be created while the welcome-email step fails. When the batch finishes as needing review, RosterFlow attempts to create a Jira task.

Open the task from Connection and compare its batch ID and counts with the local activity. Restore Mailpit, inspect the inbox, and resend the welcome email explicitly if needed. Retry the batch after resolving the cause. The same Jira task should show the recovered result. Review and close it yourself; RosterFlow does not change Jira workflow status.

If the batch predates Jira configuration, reopen it and use **Create / sync Jira follow-up**. Jira errors do not roll back or repeat account changes. A failure before employee processing starts may not produce a follow-up; inspect the local error first.

## Delivery and recovery

Each batch gets a stable Jira label and a locally stored issue key. RosterFlow searches for that label before creating a task and updates a known task on later attempts. Run one RosterFlow process per database.

If ticket creation times out, Jira may still have accepted it. RosterFlow records an uncertain result and never blindly sends a second create request. Check Jira for the displayed label, wait for search indexing, then use **Check / sync** in Connection. If Jira never created the ticket, the uncertain record needs investigation; the app deliberately has no force-create button.

A `401` usually means token, email, site, or gateway settings need attention. For `403`, check permissions and token scopes. For `400`, check the issue type and required project fields. A `429` waits until the displayed retry time. Remote response bodies and tokens are not saved in the activity log.

Reference: [Jira issue APIs](https://developer.atlassian.com/cloud/jira/platform/rest/v3/api-group-issues/), [enhanced issue search](https://developer.atlassian.com/cloud/jira/platform/rest/v3/api-group-issue-search/), and [authentication for personal scripts](https://developer.atlassian.com/cloud/jira/platform/basic-auth-for-rest-apis/).
