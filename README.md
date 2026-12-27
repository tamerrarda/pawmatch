# PawMatch — Animal Shelter Adoption System

Term project for **BLM3041 Database Management** (Yıldız Technical University, Fall 2026).
A PostgreSQL-backed application with a user interface for managing shelter animals, adoption applications and shelter statistics.

## Features
- **Animal records**: animals are registered with species, age, vaccination status and health records.
- **Adoption applications**: candidates apply to adopt an animal; shelter staff approve or reject applications.
- **Shelter statistics**: after every adoption, the shelter's occupancy rate and adoption statistics are updated automatically.
- **Two roles**: `admin` (shelter staff) and `candidate` (adoption candidate), each with its own screens and database privileges. Candidates sign up in the interface; the first staff accounts are added in the database, and staff can then make a candidate an admin.

## Tech stack
- **Database:** PostgreSQL 16+ (tables, constraints, sequence, index, views, PL/pgSQL functions and triggers, roles)
- **Interface:** see `app/` (plain SQL, no ORM)

## Project structure
```
sql/
  01_schema.sql         tables, primary/foreign keys, constraints, sequence, index
  02_seed.sql           sample data (at least 10 rows per table)
  03_views_queries.sql  views and application queries
  04_functions.sql      PL/pgSQL functions
  05_triggers.sql       triggers
  06_roles.sql          database roles and privileges
app/                    user interface
```

## Getting started
1. Create the database and load the SQL files in order:
   ```sh
   createdb pawmatch
   for f in sql/0*.sql; do psql -v ON_ERROR_STOP=1 -d pawmatch -f "$f"; done
   ```
2. Set a password for `pawmatch_app`, the database user the interface connects as. `06_roles.sql` creates it without one. psql asks for the new password:
   ```sh
   psql -d pawmatch -c '\password pawmatch_app'
   ```
   If you ran an earlier version of `06_roles.sql`, the user still has the old shared password: roles survive `dropdb`, and running the file again does not change it. Run the same command to replace it.
3. Copy `.env.example` to `.env` and fill in your database connection details, with the password from step 2 as `PGPASSWORD`.
4. Start the interface by following the instructions in `app/`.

### Updating an existing database
To pick up new functions, triggers and privileges without reloading the sample data, run only these files again:
```sh
psql -v ON_ERROR_STOP=1 -d pawmatch -c "ALTER TABLE app_user ALTER COLUMN role SET DEFAULT 'candidate'"
for f in sql/04_functions.sql sql/05_triggers.sql sql/06_roles.sql; do psql -v ON_ERROR_STOP=1 -d pawmatch -f "$f"; done
```
The first command is needed for candidate sign-up if the database was created before it was added to `01_schema.sql`.

## Team
- Tamer
- Baran Aktan
- Yunus
- Baran Arçeken
