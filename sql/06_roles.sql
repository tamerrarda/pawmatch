-- PawMatch: database roles and privileges (Req 13). Run last.
-- The application connects as pawmatch_app and switches to admin_role or
-- candidate_role with SET ROLE after login, so PostgreSQL enforces the
-- difference between the two profiles.
-- Functions and triggers run with the caller's privileges, so each role also
-- gets what they read and write. The one exception is trgf_check_applicant
-- (05_triggers.sql), which runs with its owner's privileges.
SET client_encoding = 'UTF8';

-- All or nothing: if a statement fails (for example because a view is missing),
-- the roles and privileges stay as they were before this file.
BEGIN;

-- Roles belong to the server, not the database: they survive dropdb.
-- pawmatch_app is created without a password; each installation sets its own
-- (see "Getting started" in README.md).
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'admin_role') THEN
    CREATE ROLE admin_role;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'candidate_role') THEN
    CREATE ROLE candidate_role;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'pawmatch_app') THEN
    CREATE ROLE pawmatch_app LOGIN;
  END IF;
END;
$$;

-- Start clean, so a privilege removed from this file is also removed on a rerun.
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM admin_role, candidate_role, pawmatch_app;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM admin_role, candidate_role, pawmatch_app;


-- Req 13: the login user. INHERIT FALSE: it has no privileges of the two roles
-- until it runs SET ROLE. Before login it can only read app_user and add a
-- candidate: role is not in the INSERT list, so it keeps its default and nobody
-- can sign up as admin. The first staff accounts are added by the database owner;
-- staff can then promote candidates.
GRANT admin_role, candidate_role TO pawmatch_app WITH INHERIT FALSE;
GRANT SELECT ON app_user TO pawmatch_app;
GRANT INSERT (full_name, email, password_hash) ON app_user TO pawmatch_app;


-- Req 13: shelter staff.
GRANT SELECT, INSERT, UPDATE, DELETE ON animal TO admin_role;
GRANT USAGE ON SEQUENCE animal_id_seq TO admin_role;          -- nextval on insert
GRANT SELECT, UPDATE ON shelter, application TO admin_role;
GRANT SELECT, INSERT ON adoption TO admin_role;
GRANT SELECT, INSERT, UPDATE ON health_record TO admin_role;
GRANT SELECT ON species, vaccine TO admin_role;
GRANT SELECT, INSERT ON animal_vaccine TO admin_role;         -- record a vaccine; no UPDATE or DELETE
GRANT SELECT (user_id, full_name, email, role), UPDATE (role) ON app_user TO admin_role;  -- not password_hash


-- Req 13: adoption candidates.
GRANT SELECT ON v_adoptable_animals, animal, species, shelter, vaccine, animal_vaccine TO candidate_role;
GRANT SELECT, DELETE ON application TO candidate_role;
-- Only these columns: status and decided_at keep their defaults, so a candidate
-- cannot insert an application that is already approved.
GRANT INSERT (user_id, animal_id, note) ON application TO candidate_role;

COMMIT;
