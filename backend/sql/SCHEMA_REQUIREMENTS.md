# Database schema requirements

Linkly uses PostgreSQL for link metadata and click analytics.

## Tables

- `links`: destination URL, generated short code, optional custom alias, expiry, and creation timestamp.
- `clicks`: link reference, hashed visitor identifier, country estimate, device, browser, and click timestamp.
- `users`: retained as an optional schema extension; the application is intentionally single-user and does not implement account registration.

## Integrity and query support

- Link codes and custom aliases must be unique.
- Click records reference their parent link.
- Indexes support link lookup, alias lookup, and analytics filtering by link and click time.
- IDs use PostgreSQL identity columns.
- Timestamps are stored as PostgreSQL timestamps and reporting-day boundaries are calculated in the Asia/Kolkata timezone.

## Safe setup

Apply `schema.sql` only to a newly created, empty database. It is not a migration script and must not be run against an existing database containing user data. Back up any database before applying future schema changes.

## Privacy

The redirect handler stores a SHA-256 hash of a random browser visitor identifier rather than storing the raw client IP address. Country is an approximate GeoIP lookup result and may be unknown or inaccurate.
