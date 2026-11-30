-- The official Postgres entrypoint runs this file as POSTGRES_USER on first boot.
-- It can also be replayed with psql on an existing development volume without resetting it.
\set ON_ERROR_STOP on
SELECT 'CREATE DATABASE fokuslah_test'
WHERE NOT EXISTS (SELECT 1 FROM pg_database WHERE datname = 'fokuslah_test')\gexec
