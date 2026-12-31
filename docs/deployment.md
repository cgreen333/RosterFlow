# Hosting RosterFlow

The current app is a local administrative tool. It has a real Keycloak connector and can send to a real Slack channel, but it has not been deployed to a public server.

A useful first hosted version would keep the administrative workspace private and offer a separate read-only demonstration for portfolio visitors. Public visitors should not be able to provision accounts, resend enrollment emails, inspect the Mailpit inbox, or retry notifications.

## Proposed layout

Use a Linux server with a persistent disk for a small single-instance deployment:

- HTTPS reverse proxy and a stable application domain.
- RosterFlow Node process with persistent SQLite storage and backups.
- Keycloak running in production mode, with PostgreSQL and a stable HTTPS issuer URL.
- A private SMTP test inbox for synthetic employee enrollment.
- The Slack webhook stored as a server-side secret.

## Work before publishing the admin app

The present server deliberately binds to loopback and checks local Host/Origin values. The provider also accepts only local Keycloak URLs. A deployment needs explicit trusted public origins and a configured HTTPS identity provider; simply exposing the local ports will not work.

The admin app needs an authenticated session and server-side admin authorization on every API, including reads. Use a maintained OIDC client library with authorization code flow and PKCE, secure session cookies, expiration/logout, and CSRF protection. Employee account sign-in already exists in Keycloak, but that does not authenticate the RosterFlow admin workbench.

The Compose file currently uses Keycloak development mode. It must be replaced with production configuration for hosting. Keep bootstrap administration and the captured email inbox private. Keycloak's production guide also describes hostname, database, and HTTPS configuration.

The current database/worker design supports one process per database. Start with one instance; a multi-instance deployment needs shared durable coordination and a different storage/worker design.

## Acceptance evidence

Before calling the hosted version complete, verify:

1. An anonymous visitor cannot read employee data or call any administrative API.
2. A normal employee cannot access admin actions.
3. An authorized admin can preview and apply a synthetic roster over HTTPS.
4. Enrollment mail reaches the private test inbox and employee sign-in works on the hosted issuer.
5. A real Slack channel receives success and attention-needed summaries.
6. A notification failure can be recovered without repeating account changes.
7. Application and database state survive a restart, and backups can be restored.

The hosting account, domain, and deployment access are still needed. No hosting resources have been created or charged for.

References:
- https://www.keycloak.org/server/containers
- https://www.keycloak.org/server/configuration-production
