# Security and local threat model

Linkly is a single-user application intended to run on the same computer as its
PostgreSQL database. Its local-only deployment model is a security boundary,
not a substitute for authentication.

## Network boundaries

- The Express API binds to `127.0.0.1` by default.
- Keep the API on loopback; do not change the host to `0.0.0.0`.
- Do not use router port forwarding, a public reverse proxy, or a shared LAN
  deployment.
- Configure `CORS_ORIGIN` with only the exact local Vite origins in use.
- CORS is enforced by browsers. It does not prevent local programs running as
  the same operating-system user from calling the API.

## Redirect behavior

Accepting arbitrary HTTP and HTTPS destination URLs is a core feature. Linkly
does not attempt to block a destination based on its hostname or content.
Consequently, anyone able to create links through the local API could create
misleading redirects. Run the app only on a trusted personal machine and
create links only for destinations you trust.

## Secrets and local data

- Keep `backend/.env` private and untracked.
- Never commit passwords, tokens, database dumps, backups, logs, or visitor
  records.
- Do not expose PostgreSQL to the public internet.
- Back up the local database before schema changes; never drop or recreate an
  existing database as an installation shortcut.
- Treat browser visitor identifiers and click history as local personal data.

## Analytics privacy

Visitor IDs are hashed before storage. GeoIP country values are approximate
estimates derived locally from the request IP; they are not precise location
data. Device and browser values are inferred from the user-agent header.

## Reporting a problem

For a local-only installation, first stop the local development servers if
unexpected access or behavior is suspected. Rotate any credential that may
have been exposed, then review local environment files and database access.
Do not attach `.env` files or raw visitor data to an issue.
