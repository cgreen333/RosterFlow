# Keycloak setup

Use a local Docker installation and fictional employee records. The app accepts only a local Keycloak URL and the `rosterflow` realm.

## Start the server

From the repository root:

```sh
npm run keycloak
```

The command creates `.env` if needed, starts Docker Compose, waits for the server, and runs realm setup. It sets `RF_MODE=keycloak` only after setup succeeds. It reuses an existing `.env` so credentials are not replaced.

When it finishes, stop RosterFlow with Ctrl+C and run `npm start` again. The **Identity connection** panel should show **Keycloak connected · rosterflow realm**. If it reports an error, fix the connection before running any batches. There is no automatic fallback to the simulator.

For startup details, run:

```sh
docker compose logs keycloak
```

You can still run the steps separately with `node configure.js`, `docker compose up -d`, and `npm run setup`. Manual setup leaves the mode unchanged; set `RF_MODE=keycloak` in `.env` yourself in that case.

Setup creates the `rosterflow` realm, its three `rf-` department groups, and the `rosterflow-worker` service account. It gives the worker `manage-users`, `view-users`, `query-users`, and `query-groups` permissions in that realm. It also enables admin editing of custom user attributes so the account ownership markers can be saved.

These permissions are broad within the realm. Review them before adapting this for a shared environment.

## Connect the app

In `.env`, set `RF_MODE=keycloak` and restart `npm start`. Demo and Keycloak modes have separate SQLite databases.

Open http://127.0.0.1:8080/admin/ to inspect accounts. The development admin username is `rosterflow-admin`. Its password is the value of `RF_BOOTSTRAP_PASSWORD` in `.env`. The app uses the worker service account rather than this admin login.

Existing realms and clients are reused by setup. Re-running it does not reset their credentials. If you lose `.env`, restore the original file; generating another one will not change passwords in an existing Docker volume.

`docker compose stop` and `docker compose down` preserve the named data volume. Deleting the volume erases the lab's Keycloak accounts.

## Check the integration

1. Run the onboarding sample and inspect all three accounts and department groups in Keycloak.
2. Import it again and check that no changes are proposed.
3. Run the transfer/departure sample. Alex should be disabled, Morgan should belong to Operations, and Jordan should be unchanged.
4. Stop Keycloak while applying a batch. Check the error, start it again, and approve a retry.
5. Restart the app and check that the batch history is still there.

The connector is tested against an HTTP test server. Docker startup, realm setup, and this walkthrough still need to be checked against a real Keycloak container.

If an account was edited outside RosterFlow after a preview, make a new preview. If an operation partially finished or the app stopped mid-batch, inspect the real account before retrying. Retries reconcile current state; they do not undo earlier writes.

## References

- [Docker quickstart](https://www.keycloak.org/getting-started/getting-started-docker)
- [Admin REST API](https://www.keycloak.org/docs-api/latest/rest-api/index.html)
- [Administration guide](https://www.keycloak.org/docs/latest/server_admin/)

## Docker check errors

The launcher checks the command, engine, Linux container mode, and Compose before changing configuration.

- **Command not found:** if Docker Desktop was recently installed, close and reopen the terminal. Check `docker --version` in the new terminal.
- **Cannot reach the engine:** check Docker Desktop's engine status. If it says running, use `docker context show` and `docker info` in the same terminal to inspect the connection. The launcher preserves Docker's original error.
- **Windows containers:** switch to Linux containers in Docker Desktop; Keycloak uses a Linux image.
- **Compose unavailable:** check `docker compose version` and your Docker Desktop installation.

No data reset or container deletion is needed for these checks.

## Worker token rejected (401)

Recent Keycloak releases require custom Admin API clients to have the built-in `kc-admin-api` client scope. The worker also needs its existing user-management roles. Setup now assigns the scope as a default on both new and existing worker clients.

If setup reached its final worker check and failed with HTTP 401, pull the latest code and rerun `npm run keycloak`. It repairs the existing client and obtains a fresh token. Keep your `.env` and Docker volume; credentials and employee accounts do not need to be reset.

Reference: [Keycloak's Admin API audience requirement](https://www.keycloak.org/docs/latest/upgrading/).

## Welcome emails

`npm run try` and `npm run keycloak` also start Mailpit and configures the dedicated realm to send mail to it. Open http://127.0.0.1:8025 to read local welcome emails. The SMTP port is available only inside the Docker network. Follow the [enrollment walkthrough](enrollment.md) to verify an address, set a password, and test employee sign-in.
