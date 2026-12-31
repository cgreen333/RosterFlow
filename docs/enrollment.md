# Testing enrollment as IT and as an employee

RosterFlow provisions the account. Keycloak sends the welcome email, verifies the email address, collects the password, and handles employee sign-in. RosterFlow never receives the password.

The Docker setup includes Mailpit, a local SMTP server and web inbox. Keycloak delivers real enrollment messages to it, but Mailpit does not forward them to outside addresses. This lets you use the sample `.test` addresses without an email provider or real employee mailbox.

## Update your existing setup

Stop RosterFlow with Ctrl+C. In its terminal:

```sh
git pull
npm run keycloak
npm start
```

Setup keeps your existing Keycloak data and credentials. It adds Mailpit, configures the realm's SMTP settings to use `mailpit:1025`, installs the welcome email theme, requires email verification, and sets a minimum password length of 12 characters. This configuration is for the dedicated local `rosterflow` realm. It replaces that realm's previous SMTP configuration with the test inbox.

Keep these pages open:

| Page | Address |
| --- | --- |
| RosterFlow admin workbench | http://127.0.0.1:3000 |
| Captured welcome emails | http://127.0.0.1:8025 |
| Keycloak administration | http://127.0.0.1:8080/admin/ |
| Employee account/sign-in | http://127.0.0.1:8080/realms/rosterflow/account/ |

## Act as IT

1. Confirm that RosterFlow says Keycloak connected.
2. On **Import roster**, expand **Try a sample roster** and choose **Email enrollment**. Jamie Kim has employee ID `2001` and email `jamie@example.test`.
3. Preview the roster. A new account should show **Send welcome email** along with its account/group changes.
4. Type `APPLY` and execute. RosterFlow enables the account with required enrollment actions and asks Keycloak to send the email.
5. Click **View employees** to open the accounts table. Jamie should show **Welcome email sent**.
6. Open the email inbox. Find **Welcome to RosterFlow — set up your account**, addressed to Jamie.

If Jamie already exists from an earlier test, importing the roster will not automatically send another email. Use **Send welcome email** in the account table if the account has no password. The same action works for the original sample accounts created before enrollment was added, provided they are enabled and have no password.

## Act as Jamie

1. Open the welcome message in Mailpit and copy its setup link.
2. Open the link in a private/incognito browser window to keep the employee session separate from your admin session.
3. Follow Keycloak's steps to verify the email address and choose a password of at least 12 characters. Do not paste the password in RosterFlow or send it in chat.
4. Open the employee sign-in page in that private window. If the setup link has already signed you in, sign out first so you can test the password.
5. Sign in as `employee-2001` with the password you chose. You should see Jamie's Keycloak account page.
6. Back in RosterFlow, click **Refresh accounts**. Jamie should now show **Setup complete**. This means Keycloak reports a password, a verified email, and no outstanding required actions; it is not a record of the sign-in itself.

The link expires after 30 minutes. If it expires before setup is finished and the account still has no password, use **Send another email**. There is a one-minute resend cooldown.

## Test the failure cases

- Import the same employee again: no duplicate account and no automatic second email.
- Stop Mailpit with `docker compose stop mailpit`, then create a fresh test employee. Account provisioning can succeed while email sending fails. Inspect the batch error and the account state.
- Start Mailpit again with `docker compose up -d mailpit`. Check the inbox first: a timeout can leave delivery uncertain. After the cooldown, explicitly send another welcome email if needed, then approve retry for the failed batch.
- Disable a test employee using a `terminated` roster row. The workbench must not offer enrollment for that account. Sign out of the employee account page, then try signing in again; Keycloak should reject the disabled account. Existing downstream access-token expiry is a separate concern.

## Current boundaries

The workbench still trusts the local operator; this does not add an admin login or separate approver permissions to RosterFlow. Mailpit gives anyone with access to your local inbox access to test enrollment links. Keep this setup local and use fictional data.

SMTP acceptance is recorded separately from employee enrollment. If delivery is uncertain or the server stops while sending, RosterFlow does not automatically repeat the message. An operator reviews the inbox and authorizes another attempt. Exactly-once delivery cannot be guaranteed across SMTP and SQLite.

Once an employee has a password, this feature will not send another password-setup invitation. Password recovery or incomplete actions for those accounts should be handled through Keycloak. Resending an invitation is not guaranteed to invalidate earlier unexpired links; protect the test inbox accordingly.

Changing to real email delivery would require your organization's SMTP configuration, TLS/authentication, and operational policies. This setup intentionally captures all messages locally.

## Validation

Automated tests cover required actions on account creation, the enrollment API request, no duplicate email on repeated imports, explicit enrollment of existing accounts, uncertain delivery, cooldowns, ownership, disabled accounts, and completed-password protection. They use test doubles. Docker, SMTP delivery, FreeMarker email rendering, and the browser password/sign-in flow must still be verified using this walkthrough on a machine with Docker.

References:

- [Keycloak execute-actions-email API](https://www.keycloak.org/docs-api/latest/rest-api/index.html)
- [Mailpit Docker setup](https://mailpit.axllent.org/docs/install/docker/)
