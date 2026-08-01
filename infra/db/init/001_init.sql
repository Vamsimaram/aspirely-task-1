-- =============================================================================
-- Northwind Platform — initial schema and seed data
-- =============================================================================
-- Scripts in this directory are mounted into the Postgres container at
-- /docker-entrypoint-initdb.d and executed ONCE, in filename order, the first
-- time the database volume is created.
--
-- IMPORTANT: editing this file does NOT re-run it against an existing volume.
-- To pick up changes locally, run `make db-reset` (destroys all local data).
--
-- Once the team adopts a migration tool, this file stays as the bootstrap for
-- a brand-new database and incremental changes move into versioned migrations.
-- =============================================================================

BEGIN;

-- -----------------------------------------------------------------------------
-- services — the catalogue of services registered on the platform.
-- Seeded so `GET /api/services` returns real rows on a fresh clone, which
-- proves the API-to-database path is genuinely working.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS services (
    id         SERIAL PRIMARY KEY,
    name       TEXT        NOT NULL UNIQUE,
    owner_team TEXT        NOT NULL,
    repo_url   TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

COMMENT ON TABLE services IS 'Catalogue of services registered on the Northwind platform.';
COMMENT ON COLUMN services.owner_team IS 'Team accountable for on-call and deploys.';

-- Most lookups filter by owning team, so index it.
CREATE INDEX IF NOT EXISTS services_owner_team_idx ON services (owner_team);

INSERT INTO services (name, owner_team, repo_url)
VALUES
    ('northwind-api',      'platform',     'https://github.com/northwind/platform'),
    ('northwind-web',      'platform',     'https://github.com/northwind/platform'),
    ('identity-service',   'security',     'https://github.com/northwind/identity'),
    ('billing-service',    'commerce',     'https://github.com/northwind/billing'),
    ('notification-relay', 'messaging',    NULL)
ON CONFLICT (name) DO NOTHING;

COMMIT;
