-- Linkly PostgreSQL schema, based on the catalog details supplied for the
-- existing link_shortener database.
--
-- Create a NEW, empty database first, then apply from the project root:
--   createdb -h localhost -p 5432 -U postgres link_shortener
--   psql -X -h localhost -p 5432 -U postgres -d link_shortener -v ON_ERROR_STOP=1 -f backend/sql/schema.sql
--
-- Do not run this against an existing database. This script has no DROP,
-- TRUNCATE, or overwrite operations.
--
-- The existing database catalog confirms GENERATED ALWAYS identity IDs,
-- identity sequences users_id_seq, links_id_seq, and clicks_id_seq, and the
-- secondary index definitions included below. There are no required triggers
-- or custom public trigger functions.

BEGIN;

CREATE TABLE public.users (
  id BIGINT GENERATED ALWAYS AS IDENTITY,
  name VARCHAR NOT NULL,
  email VARCHAR NOT NULL,
  password_hash TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT users_pkey PRIMARY KEY (id),
  CONSTRAINT users_email_key UNIQUE (email)
);

CREATE TABLE public.links (
  id BIGINT GENERATED ALWAYS AS IDENTITY,
  user_id BIGINT NULL,
  original_url TEXT NOT NULL,
  short_code VARCHAR NOT NULL,
  custom_alias VARCHAR NULL,
  expires_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT links_pkey PRIMARY KEY (id),
  CONSTRAINT links_short_code_key UNIQUE (short_code),
  CONSTRAINT links_custom_alias_key UNIQUE (custom_alias),
  CONSTRAINT links_user_id_fkey
    FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE
);

CREATE TABLE public.clicks (
  id BIGINT GENERATED ALWAYS AS IDENTITY,
  link_id BIGINT NULL,
  visitor_hash VARCHAR NULL,
  country VARCHAR NULL,
  device VARCHAR NULL,
  browser VARCHAR NULL,
  clicked_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT clicks_pkey PRIMARY KEY (id),
  CONSTRAINT clicks_link_id_fkey
    FOREIGN KEY (link_id) REFERENCES public.links(id) ON DELETE CASCADE
);

CREATE INDEX idx_links_short_code
  ON public.links USING btree (short_code);
CREATE INDEX idx_clicks_link_id
  ON public.clicks USING btree (link_id);
CREATE INDEX idx_clicks_clicked_at
  ON public.clicks USING btree (clicked_at);

COMMIT;
