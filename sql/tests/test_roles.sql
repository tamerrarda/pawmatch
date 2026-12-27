-- Tests for sign-up as pawmatch_app, the candidate's privileges on application
-- and both roles' privileges on app_user and animal_vaccine in sql/06_roles.sql (Req 13).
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

  -- Sign-up, as the login user before SET ROLE: the new account is a candidate
  SET LOCAL ROLE pawmatch_app;
  INSERT INTO app_user (full_name, email, password_hash)
    VALUES ('Yeni Aday', 'yeni.aday@example.com', 'x') RETURNING * INTO rec;
  ASSERT rec.role = 'candidate', 'sign-up: a new account must be a candidate';

  -- Negative: nobody can choose a role while signing up, or change it later
  v_denied := FALSE;
  BEGIN
    INSERT INTO app_user (full_name, email, password_hash, role)
      VALUES ('Sahte Admin', 'sahte.admin@example.com', 'x', 'admin');
  EXCEPTION WHEN insufficient_privilege THEN
    v_denied := TRUE;
  END;
  ASSERT v_denied, 'sign-up: choosing the admin role must be denied';
  v_denied := FALSE;
  BEGIN
    UPDATE app_user SET role = 'admin' WHERE user_id = rec.user_id;
  EXCEPTION WHEN insufficient_privilege THEN
    v_denied := TRUE;
  END;
  ASSERT v_denied, 'sign-up: changing the role must be denied';
  RESET ROLE;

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

  RESET ROLE;
  SET LOCAL ROLE admin_role;
  BEGIN
    UPDATE app_user SET role = 'admin' WHERE user_id = v_user;
    ASSERT FALSE, 'pending application must prevent promotion';
  EXCEPTION WHEN raise_exception THEN
    ASSERT SQLERRM = 'Bekleyen başvurusu olan aday admin yapılamaz.';
  END;
  RESET ROLE;
  SET LOCAL ROLE candidate_role;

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

  -- Negative: a candidate cannot make anyone an admin
  v_denied := FALSE;
  BEGIN
    UPDATE app_user SET role = 'admin' WHERE user_id = v_user;
  EXCEPTION WHEN insufficient_privilege THEN
    v_denied := TRUE;
  END;
  ASSERT v_denied, 'candidate: changing a role must be denied';

  -- Staff can make a candidate an admin, but cannot read or change passwords
  RESET ROLE;
  SET LOCAL ROLE admin_role;
  UPDATE app_user SET role = 'admin' WHERE user_id = v_user AND role = 'candidate';
  GET DIAGNOSTICS v_count = ROW_COUNT;
  ASSERT v_count = 1, 'admin: promoting a candidate must work';
  v_denied := FALSE;
  BEGIN
    UPDATE app_user SET password_hash = 'x' WHERE user_id = v_user;
  EXCEPTION WHEN insufficient_privilege THEN
    v_denied := TRUE;
  END;
  ASSERT v_denied, 'admin: changing a password must be denied';
  v_denied := FALSE;
  BEGIN
    PERFORM password_hash FROM app_user WHERE user_id = v_user;
  EXCEPTION WHEN insufficient_privilege THEN
    v_denied := TRUE;
  END;
  ASSERT v_denied, 'admin: reading a password hash must be denied';

  -- A candidate request started before the promotion may arrive late.
  RESET ROLE;
  SET LOCAL ROLE candidate_role;
  BEGIN
    INSERT INTO application (user_id, animal_id) VALUES (v_user, v_animal);
    ASSERT FALSE, 'a promoted account must not apply';
  EXCEPTION WHEN raise_exception THEN
    ASSERT SQLERRM = 'Yalnızca adaylar başvuru yapabilir.';
  END;
  RESET ROLE;
  SET LOCAL ROLE admin_role;

  -- Staff can record a vaccine once per animal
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
