# Linkly PostgreSQL schema verification

## Status

The schema details below were supplied from direct inspection of the existing PostgreSQL catalog. They are reflected in [`schema.sql`](./schema.sql). No DDL was run against the existing database.

The script has not been executed against a separate empty database in this session. Treat the schema as catalog-matched but not independently installation-tested.

## Verified schema

### `users`

| Column | Type | Constraints/default |
|---|---|---|
| `id` | `BIGINT` | `GENERATED ALWAYS AS IDENTITY`, primary key; sequence `users_id_seq` |
| `name` | `VARCHAR` | `NOT NULL` |
| `email` | `VARCHAR` | `NOT NULL`, unique (`users_email_key`) |
| `password_hash` | `TEXT` | `NOT NULL` |
| `created_at` | `TIMESTAMPTZ` | Nullable, default `CURRENT_TIMESTAMP` |

### `links`

| Column | Type | Constraints/default |
|---|---|---|
| `id` | `BIGINT` | `GENERATED ALWAYS AS IDENTITY`, primary key; sequence `links_id_seq` |
| `user_id` | `BIGINT` | Nullable, references `users(id)` with `ON DELETE CASCADE` |
| `original_url` | `TEXT` | `NOT NULL` |
| `short_code` | `VARCHAR` | `NOT NULL`, unique (`links_short_code_key`) |
| `custom_alias` | `VARCHAR` | Nullable, unique (`links_custom_alias_key`) |
| `expires_at` | `TIMESTAMPTZ` | Nullable |
| `created_at` | `TIMESTAMPTZ` | Nullable, default `CURRENT_TIMESTAMP` |

### `clicks`

| Column | Type | Constraints/default |
|---|---|---|
| `id` | `BIGINT` | `GENERATED ALWAYS AS IDENTITY`, primary key; sequence `clicks_id_seq` |
| `link_id` | `BIGINT` | Nullable, references `links(id)` with `ON DELETE CASCADE` |
| `visitor_hash` | `VARCHAR` | Nullable |
| `country` | `VARCHAR` | Nullable |
| `device` | `VARCHAR` | Nullable |
| `browser` | `VARCHAR` | Nullable |
| `clicked_at` | `TIMESTAMPTZ` | Nullable, default `CURRENT_TIMESTAMP` |

Verified non-constraint indexes:

```sql
CREATE INDEX idx_links_short_code ON public.links USING btree (short_code);
CREATE INDEX idx_clicks_link_id ON public.clicks USING btree (link_id);
CREATE INDEX idx_clicks_clicked_at ON public.clicks USING btree (clicked_at);
```

Primary key and unique constraints also create their associated indexes. No triggers or custom public trigger functions are required.

## Backend query compatibility

Backend source and test SQL reference these columns:

- `links`: `id`, `original_url`, `short_code`, `custom_alias`, `expires_at`, and `created_at`. The nullable `user_id` is not used by current backend SQL.
- `clicks`: `id`, `link_id`, `visitor_hash`, `country`, `device`, `browser`, and `clicked_at`.
- `users`: no current backend insert, update, select, or delete query.

Link creation omits `id` and reads the generated value using `RETURNING id`; redirect click insertion omits `id` and `clicked_at`. The verified identity definitions support those insert statements. The `created_at` defaults support the link insert as written. Current user insertion is outside the backend's implemented behavior.

The table/column compatibility is based on static SQL-to-catalog comparison. No SQL statements were executed against the live database in this task.

## Timestamp and timezone behavior

All relevant timestamp columns are nullable `TIMESTAMPTZ` with `CURRENT_TIMESTAMP` defaults, matching the supplied catalog. Analytics SQL derives day boundaries and groups by calendar date using `Asia/Kolkata`, comparing the resulting instants with `clicked_at`. This is independent of the PostgreSQL session timezone. No additional timezone setting or trigger is required by the inspected SQL.

## Fresh database setup

Create a new, empty database and apply [`schema.sql`](./schema.sql) from the project root using the commands in that file. Do not execute it against the existing `link_shortener` database. It contains no destructive DDL.
