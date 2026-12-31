# Local project scope

RosterFlow is distributed as a local project. Cloud hosting is not part of the current scope.

Use the [installation guide](../README.md) and [admin walkthrough](try-it.md). Each person runs Keycloak, Mailpit, and RosterFlow on their own computer and can connect a real Slack test channel.

If hosting becomes a future goal, the admin workspace would need authentication and server-side authorization, explicit trusted origins, HTTPS, persistent storage/backups, and production Keycloak configuration. The current local app should not be exposed publicly as an administrative service.
