-- Tests for the candidate's privileges on application and for both roles'
-- privileges on animal_vaccine in sql/06_roles.sql (Req 13).
-- Run as a superuser after all sql/0*.sql files:
--   psql -v ON_ERROR_STOP=1 -d pawmatch -f sql/tests/test_roles.sql
-- The script adds its own rows and rolls everything back at the end
-- (only sequence numbers move on). A failed check stops it with an error.
SET client_encoding = 'UTF8';
BEGIN;

DO $$
DECLARE
  v_species INTEGER;
  v_shelter INTEGER;
  v_user    INTEGER;
  v_animal  INTEGER;
  v_app     INTEGER;
  v_vaccine INTEGER;
  v_count   INTEGER;
  v_denied  BOOLEAN;
  rec       RECORD;
BEGIN
  -- Fixtures
  INSERT INTO species (name) VALUES ('Test Türü') RETURNING species_id INTO v_species;
  INSERT INTO shelter (name, city, capacity) VALUES ('Test Barınağı', 'Test Şehri', 2)
    RETURNING shelter_id INTO v_shelter;
  INSERT INTO app_user (full_name, email, password_hash, role)
    VALUES ('Test Aday', 'test.aday@example.com', 'x', 'candidate') RETURNING user_id INTO v_user;
  INSERT INTO animal (name, species_id, shelter_id, age, gender, intake_date)
    VALUES ('Pamuk', v_species, v_shelter, 1, 'female', CURRENT_DATE) RETURNING animal_id INTO v_animal;
  INSERT INTO vaccine (name) VALUES ('Test Aşısı') RETURNING vaccine_id INTO v_vaccine;

  SET LOCAL ROLE candidate_role;

  -- Negative: a candidate cannot choose the status or the decision date
  v_denied := FALSE;
  BEGIN
    INSERT INTO application (user_id, animal_id, status) VALUES (v_user, v_animal, 'approved');
  EXCEPTION WHEN insufficient_privilege THEN
    v_denied := TRUE;
  END;
  ASSERT v_denied, 'candidate: inserting an approved application must be denied';

  v_denied := FALSE;
  BEGIN
    INSERT INTO application (user_id, animal_id, decided_at) VALUES (v_user, v_animal, now());
  EXCEPTION WHEN insufficient_privilege THEN
    v_denied := TRUE;
  END;
  ASSERT v_denied, 'candidate: inserting decided_at must be denied';

  -- The statement the interface runs still works and gives a pending application
  INSERT INTO application (user_id, animal_id, note) VALUES (v_user, v_animal, 'Test notu')
    RETURNING application_id INTO v_app;
  SELECT * INTO rec FROM application WHERE application_id = v_app;
  ASSERT rec.status = 'pending' AND rec.decided_at IS NULL, 'candidate: a new application must be pending';

  -- Negative: a candidate cannot approve it afterwards
  v_denied := FALSE;
  BEGIN
    UPDATE application SET status = 'approved' WHERE application_id = v_app;
  EXCEPTION WHEN insufficient_privilege THEN
    v_denied := TRUE;
  END;
  ASSERT v_denied, 'candidate: updating an application must be denied';

  -- Withdrawing still works
  DELETE FROM application WHERE application_id = v_app AND user_id = v_user AND status = 'pending';
  GET DIAGNOSTICS v_count = ROW_COUNT;
  ASSERT v_count = 1, 'candidate: withdrawing a pending application must work';

  -- Negative: a candidate cannot record a vaccine
  v_denied := FALSE;
  BEGIN
    INSERT INTO animal_vaccine (animal_id, vaccine_id, applied_date) VALUES (v_animal, v_vaccine, CURRENT_DATE);
  EXCEPTION WHEN insufficient_privilege THEN
    v_denied := TRUE;
  END;
  ASSERT v_denied, 'candidate: recording a vaccine must be denied';

  -- Staff can record a vaccine once per animal
  RESET ROLE;
  SET LOCAL ROLE admin_role;
  INSERT INTO animal_vaccine (animal_id, vaccine_id, applied_date) VALUES (v_animal, v_vaccine, CURRENT_DATE);
  v_denied := FALSE;
  BEGIN
    INSERT INTO animal_vaccine (animal_id, vaccine_id, applied_date) VALUES (v_animal, v_vaccine, CURRENT_DATE - 1);
  EXCEPTION WHEN unique_violation THEN
    v_denied := TRUE;
  END;
  ASSERT v_denied, 'admin: recording the same vaccine twice must be refused';

  -- Negative: staff cannot change or delete a recorded vaccine
  v_denied := FALSE;
  BEGIN
    UPDATE animal_vaccine SET applied_date = CURRENT_DATE - 1 WHERE animal_id = v_animal;
  EXCEPTION WHEN insufficient_privilege THEN
    v_denied := TRUE;
  END;
  ASSERT v_denied, 'admin: updating a recorded vaccine must be denied';
  v_denied := FALSE;
  BEGIN
    DELETE FROM animal_vaccine WHERE animal_id = v_animal;
  EXCEPTION WHEN insufficient_privilege THEN
    v_denied := TRUE;
  END;
  ASSERT v_denied, 'admin: deleting a recorded vaccine must be denied';

  RESET ROLE;
  RAISE NOTICE 'test_roles.sql: all checks passed';
END;
$$;

ROLLBACK;
