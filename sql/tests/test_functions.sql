-- Tests for sql/04_functions.sql (Req 11).
-- Run after all sql/0*.sql files:
--   psql -v ON_ERROR_STOP=1 -d pawmatch -f sql/tests/test_functions.sql
-- The script adds its own rows and rolls everything back at the end
-- (only sequence numbers move on). A failed check stops it with an error.
SET client_encoding = 'UTF8';
BEGIN;

DO $$
DECLARE
  v_species   INTEGER;
  v_shelter   INTEGER;
  v_user      INTEGER;
  v_other     INTEGER;
  v_best      INTEGER;
  v_plain     INTEGER;
  v_old       INTEGER;
  v_app       INTEGER;
  v_count     INTEGER;
  v_failed    BOOLEAN;
  rec         RECORD;
BEGIN
  -- Fixtures
  INSERT INTO species (name) VALUES ('Test Türü') RETURNING species_id INTO v_species;
  INSERT INTO shelter (name, city, capacity) VALUES ('Test Barınağı', 'Test Şehri', 20)
    RETURNING shelter_id INTO v_shelter;
  INSERT INTO vaccine (name, is_mandatory) VALUES ('Test Aşısı', TRUE);
  INSERT INTO app_user (full_name, email, password_hash, role)
    VALUES ('Test Aday', 'test.aday@example.com', 'x', 'candidate') RETURNING user_id INTO v_user;
  INSERT INTO app_user (full_name, email, password_hash, role)
    VALUES ('Test Aday 2', 'test.aday2@example.com', 'x', 'candidate') RETURNING user_id INTO v_other;

  INSERT INTO animal (name, species_id, shelter_id, age, gender, intake_date)
    VALUES ('Aşılı Yavru', v_species, v_shelter, 0, 'female', CURRENT_DATE - 400) RETURNING animal_id INTO v_best;
  INSERT INTO animal (name, species_id, shelter_id, age, gender, intake_date)
    VALUES ('Sıradan', v_species, v_shelter, 5, 'male', CURRENT_DATE) RETURNING animal_id INTO v_plain;
  INSERT INTO animal (name, species_id, shelter_id, age, gender, intake_date)
    VALUES ('Yaşlı', v_species, v_shelter, 12, 'male', CURRENT_DATE) RETURNING animal_id INTO v_old;
  INSERT INTO animal_vaccine (animal_id, vaccine_id, applied_date)
    SELECT v_best, vaccine_id, CURRENT_DATE FROM vaccine WHERE is_mandatory;

  -- fn_recommend_animals: age limit, ranking, score and reason
  SELECT COUNT(*) INTO v_count FROM fn_recommend_animals(v_user, v_species, 5);
  ASSERT v_count = 2, 'recommend: animals above the age limit must be left out';

  SELECT * INTO rec FROM fn_recommend_animals(v_user, v_species, 5) LIMIT 1;
  ASSERT rec.animal_id = v_best, 'recommend: the vaccinated, long-waiting puppy must come first';
  ASSERT rec.score = 100, 'recommend: a perfect match must score 100';
  ASSERT rec.reason = 'Zorunlu aşıları tamam. Henüz yavru. 400 gündür yuva bekliyor.',
    'recommend: unexpected reason: ' || rec.reason;

  SELECT * INTO rec FROM fn_recommend_animals(v_user, v_species, 5) OFFSET 1;
  ASSERT rec.score = 0, 'recommend: an animal with no advantage must score 0';
  ASSERT rec.reason = 'Seçtiğiniz tür ve yaşa uygun.', 'recommend: default reason expected';

  -- max_age = 0 must not divide by zero
  SELECT COUNT(*) INTO v_count FROM fn_recommend_animals(v_user, v_species, 0);
  ASSERT v_count = 1, 'recommend: max_age 0 must return newborns only';

  -- Animals the candidate applied for disappear, but only for that candidate
  INSERT INTO application (user_id, animal_id, note) VALUES (v_user, v_best, 'Test notu')
    RETURNING application_id INTO v_app;
  SELECT COUNT(*) INTO v_count FROM fn_recommend_animals(v_user, v_species, 5) r WHERE r.animal_id = v_best;
  ASSERT v_count = 0, 'recommend: already applied animals must be left out';
  SELECT COUNT(*) INTO v_count FROM fn_recommend_animals(v_other, v_species, 5) r WHERE r.animal_id = v_best;
  ASSERT v_count = 1, 'recommend: other candidates must still see the animal';

  -- At most 10 rows
  INSERT INTO animal (name, species_id, shelter_id, age, gender, intake_date)
    SELECT 'Test ' || g, v_species, v_shelter, 3, 'male', CURRENT_DATE FROM generate_series(1, 12) g;
  SELECT COUNT(*) INTO v_count FROM fn_recommend_animals(v_other, v_species, 40);
  ASSERT v_count = 10, 'recommend: at most 10 rows expected';

  -- Unknown species: empty result, no error
  SELECT COUNT(*) INTO v_count FROM fn_recommend_animals(v_user, -1, 40);
  ASSERT v_count = 0, 'recommend: unknown species must return no rows';

  -- fn_shelter_report before and after an adoption (15 animals, capacity 20)
  SELECT * INTO rec FROM fn_shelter_report(v_shelter);
  ASSERT rec.current_count = 15 AND rec.occupancy_pct = 75.0, 'report: occupancy must be 15/20 = 75%';
  ASSERT rec.total_adoptions = 0 AND rec.pending_applications = 1, 'report: 0 adoptions and 1 pending expected';

  UPDATE application SET status = 'approved', decided_at = now() WHERE application_id = v_app;
  SELECT * INTO rec FROM fn_shelter_report(v_shelter);
  ASSERT rec.current_count = 14 AND rec.occupancy_pct = 70.0, 'report: occupancy must drop to 70%';
  ASSERT rec.total_adoptions = 1 AND rec.adoptions_last_30_days = 1 AND rec.pending_applications = 0,
    'report: the adoption must be counted';

  UPDATE adoption SET adopted_at = now() - INTERVAL '60 days' WHERE application_id = v_app;
  SELECT * INTO rec FROM fn_shelter_report(v_shelter);
  ASSERT rec.total_adoptions = 1 AND rec.adoptions_last_30_days = 0, 'report: old adoptions are not recent';

  v_failed := FALSE;
  BEGIN
    PERFORM * FROM fn_shelter_report(-1);
  EXCEPTION WHEN raise_exception THEN
    v_failed := TRUE;
  END;
  ASSERT v_failed, 'report: unknown shelter must raise an error';

  -- fn_user_application_history: own rows only, newest first
  INSERT INTO application (user_id, animal_id, applied_at) VALUES (v_user, v_plain, now() + INTERVAL '1 minute');
  INSERT INTO application (user_id, animal_id) VALUES (v_other, v_old);
  SELECT COUNT(*) INTO v_count FROM fn_user_application_history(v_user, NULL);
  ASSERT v_count = 2, 'history: only the candidate''s own applications expected';
  SELECT * INTO rec FROM fn_user_application_history(v_user, NULL) LIMIT 1;
  ASSERT rec.animal_name = 'Sıradan' AND rec.status = 'pending' AND rec.decided_at IS NULL,
    'history: the newest application must come first';
  SELECT * INTO rec FROM fn_user_application_history(v_user, NULL) OFFSET 1;
  ASSERT rec.application_id = v_app AND rec.status = 'approved' AND rec.decided_at IS NOT NULL
     AND rec.note = 'Test notu' AND rec.species_name = 'Test Türü' AND rec.shelter_name = 'Test Barınağı',
    'history: approved application has wrong details';
  SELECT COUNT(*) INTO v_count FROM fn_user_application_history(-1, NULL);
  ASSERT v_count = 0, 'history: unknown user must return no rows';

  -- Status filter: v_user has one approved and one pending application
  SELECT * INTO rec FROM fn_user_application_history(v_user, 'approved');
  ASSERT rec.application_id = v_app, 'history: the approved filter must return the approved application';
  SELECT COUNT(*) INTO v_count FROM fn_user_application_history(v_user, 'approved');
  ASSERT v_count = 1, 'history: the approved filter must return one row';
  SELECT * INTO rec FROM fn_user_application_history(v_user, 'pending');
  ASSERT rec.animal_name = 'Sıradan', 'history: the pending filter must return the pending application';
  SELECT COUNT(*) INTO v_count FROM fn_user_application_history(v_user, 'pending');
  ASSERT v_count = 1, 'history: the pending filter must not return other candidates'' rows';
  SELECT COUNT(*) INTO v_count FROM fn_user_application_history(v_user, 'rejected');
  ASSERT v_count = 0, 'history: the rejected filter must return no rows here';

  -- Updating an older installation must not leave the one-parameter version behind
  ASSERT to_regprocedure('fn_user_application_history(integer)') IS NULL,
    'history: the old one-parameter version must be gone';

  RAISE NOTICE 'test_functions.sql: all checks passed';
END;
$$;

ROLLBACK;
