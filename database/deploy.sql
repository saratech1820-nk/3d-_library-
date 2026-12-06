\set ON_ERROR_STOP on
BEGIN;
SELECT pg_advisory_xact_lock(663751830);

CREATE TABLE IF NOT EXISTS librarypro_schema_migrations (
    version integer PRIMARY KEY,
    applied_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP
);

SELECT NOT EXISTS (SELECT 1 FROM librarypro_schema_migrations WHERE version = 1) AS apply \gset
\if :apply
\ir migrations/V001__init_librarypro_schema.sql
INSERT INTO librarypro_schema_migrations (version) VALUES (1);
\endif

SELECT NOT EXISTS (SELECT 1 FROM librarypro_schema_migrations WHERE version = 2) AS apply \gset
\if :apply
\ir seeds/V002__seed_librarypro_catalog.sql
INSERT INTO librarypro_schema_migrations (version) VALUES (2);
\endif

SELECT NOT EXISTS (SELECT 1 FROM librarypro_schema_migrations WHERE version = 3) AS apply \gset
\if :apply
\ir migrations/V003__enterprise_rbac_portal.sql
INSERT INTO librarypro_schema_migrations (version) VALUES (3);
\endif

SELECT NOT EXISTS (SELECT 1 FROM librarypro_schema_migrations WHERE version = 4) AS apply \gset
\if :apply
\ir migrations/V004__invalidate_legacy_reset_tokens.sql
INSERT INTO librarypro_schema_migrations (version) VALUES (4);
\endif

COMMIT;
