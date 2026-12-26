-- Tests for sql/05_triggers.sql (Req 12).
-- Run after all sql/0*.sql files:
--   psql -v ON_ERROR_STOP=1 -d pawmatch -f sql/tests/test_triggers.sql
-- The script adds its own rows and rolls everything back at the end
-- (only sequence numbers move on). A failed check stops it with an error.
SET client_encoding = 'UTF8';
BEGIN;

DO $$
DECLARE
  v_species INTEGER;
  v_shelter INTEGER;
  v_user1   INTEGER;
  v_user2   INTEGER;
  v_user3   INTEGER;
  v_animal  INTEGER;
  v_second  INTEGER;
  v_app1    INTEGER;
  v_app2    INTEGER;
  v_late    INTEGER;
  v_count   INTEGER;
  v_status  TEXT;
  v_message TEXT;
  rec       RECORD;
BEGIN
  -- Fixtures: a shelter with room for two animals
  INSERT INTO species (name) VALUES ('Test Türü') RETURNING species_id INTO v_species;
  INSERT INTO shelter (name, city, capacity) VALUES ('Test Barınağı', 'Test Şehri', 2)
    RETURNING shelter_id INTO v_shelter;
  INSERT INTO app_user (full_name, email, password_hash, role)
    VALUES ('Test Aday', 'test.aday@example.com', 'x', 'candidate') RETURNING user_id INTO v_user1;
  INSERT INTO app_user (full_name, email, password_hash, role)
    VALUES ('Test Aday 2', 'test.aday2@example.com', 'x', 'candidate') RETURNING user_id INTO v_user2;
  INSERT INTO app_user (full_name, email, password_hash, role)
    VALUES ('Test Aday 3', 'test.aday3@example.com', 'x', 'candidate') RETURNING user_id INTO v_user3;

  -- T2: inserting raises the count
  INSERT INTO animal (name, species_id, shelter_id, age, gender, intake_date)
    VALUES ('Pamuk', v_species, v_shelter, 1, 'female', CURRENT_DATE) RETURNING animal_id INTO v_animal;
  INSERT INTO animal (name, species_id, shelter_id, age, gender, intake_date)
    VALUES ('Duman', v_species, v_shelter, 2, 'male', CURRENT_DATE) RETURNING animal_id INTO v_second;
  SELECT current_count INTO v_count FROM shelter WHERE shelter_id = v_shelter;
  ASSERT v_count = 2, 'T2: two inserts must raise the count to 2';

  -- T2 negative: a full shelter refuses the animal and the count stays
  v_message := NULL;
  BEGIN
    INSERT INTO animal (name, species_id, shelter_id, age, gender, intake_date)
      VALUES ('Fazla', v_species, v_shelter, 1, 'male', CURRENT_DATE);
  EXCEPTION WHEN raise_exception THEN
    v_message := SQLERRM;
  END;
  ASSERT v_message = 'Test Barınağı dolu (2/2), yeni hayvan eklenemez.',
    'T2: full shelter must be refused, got: ' || COALESCE(v_message, 'no error');
  SELECT current_count INTO v_count FROM shelter WHERE shelter_id = v_shelter;
  ASSERT v_count = 2, 'T2: a refused insert must not change the count';

  -- T2: an unknown shelter is still reported by the foreign key
  v_message := NULL;
  BEGIN
    INSERT INTO animal (name, species_id, shelter_id, age, gender, intake_date)
      VALUES ('Kayıp', v_species, -1, 1, 'male', CURRENT_DATE);
  EXCEPTION WHEN foreign_key_violation THEN
    v_message := 'fk';
  END;
  ASSERT v_message = 'fk', 'T2: unknown shelter must raise a foreign key error';

  -- T2: deleting lowers the count and makes room again
  DELETE FROM animal WHERE animal_id = v_second;
  SELECT current_count INTO v_count FROM shelter WHERE shelter_id = v_shelter;
  ASSERT v_count = 1, 'T2: delete must lower the count';
  INSERT INTO animal (name, species_id, shelter_id, age, gender, intake_date)
    VALUES ('Zeytin', v_species, v_shelter, 3, 'male', CURRENT_DATE) RETURNING animal_id INTO v_second;

  -- T2 negative: an animal with applications cannot be deleted (ON DELETE RESTRICT)
  INSERT INTO application (user_id, animal_id) VALUES (v_user1, v_animal) RETURNING application_id INTO v_app1;
  INSERT INTO application (user_id, animal_id) VALUES (v_user2, v_animal) RETURNING application_id INTO v_app2;
  v_message := NULL;
  BEGIN
    DELETE FROM animal WHERE animal_id = v_animal;
  EXCEPTION WHEN foreign_key_violation OR restrict_violation THEN
    v_message := 'fk';
  END;
  ASSERT v_message = 'fk', 'T2: deleting an animal with applications must fail';
  SELECT current_count INTO v_count FROM shelter WHERE shelter_id = v_shelter;
  ASSERT v_count = 2, 'T2: a refused delete must not change the count';

  -- T1: approval updates the animal, the shelter, adoption and the other applications
  UPDATE application SET status = 'approved', decided_at = now() WHERE application_id = v_app1;
  SELECT status INTO v_status FROM animal WHERE animal_id = v_animal;
  ASSERT v_status = 'adopted', 'T1: the animal must become adopted';
  SELECT current_count INTO v_count FROM shelter WHERE shelter_id = v_shelter;
  ASSERT v_count = 1, 'T1: approval must lower the count';
  SELECT * INTO rec FROM adoption WHERE application_id = v_app1;
  ASSERT rec.occupancy_rate_after = 50, 'T1: the adoption row must store 50 percent';
  SELECT * INTO rec FROM application WHERE application_id = v_app2;
  ASSERT rec.status = 'rejected' AND rec.decided_at IS NOT NULL, 'T1: the other application must be rejected';

  -- T1 negative: a decided application cannot be changed
  v_message := NULL;
  BEGIN
    UPDATE application SET status = 'rejected' WHERE application_id = v_app1;
  EXCEPTION WHEN raise_exception THEN
    v_message := SQLERRM;
  END;
  ASSERT v_message LIKE '%daha önce karara bağlanmış%', 'T1: a decision must be final';

  SELECT COUNT(*) INTO v_count FROM adoption ad
    JOIN application ap ON ap.application_id = ad.application_id WHERE ap.animal_id = v_animal;
  ASSERT v_count = 1, 'T1: there must be exactly one adoption';

  -- T3 negative: nobody can apply for an adopted animal
  v_message := NULL;
  BEGIN
    INSERT INTO application (user_id, animal_id) VALUES (v_user3, v_animal);
  EXCEPTION WHEN raise_exception THEN
    v_message := SQLERRM;
  END;
  ASSERT v_message = 'Bu hayvan sahiplendirilmiş, yeni başvuru yapılamaz.',
    'T3: applying for an adopted animal must be refused, got: ' || COALESCE(v_message, 'no error');
  SELECT COUNT(*) INTO v_count FROM application WHERE animal_id = v_animal;
  ASSERT v_count = 2, 'T3: a refused application must not be stored';

  -- T3: an unknown animal is still reported by the foreign key
  v_message := NULL;
  BEGIN
    INSERT INTO application (user_id, animal_id) VALUES (v_user3, -1);
  EXCEPTION WHEN foreign_key_violation THEN
    v_message := 'fk';
  END;
  ASSERT v_message = 'fk', 'T3: unknown animal must raise a foreign key error';

  -- T1 negative: a pending application for an adopted animal cannot be approved.
  -- The animal is changed directly here, because T3 no longer lets such an
  -- application in; it can only appear when both happen at the same moment.
  INSERT INTO application (user_id, animal_id) VALUES (v_user3, v_second) RETURNING application_id INTO v_late;
  UPDATE animal SET status = 'adopted' WHERE animal_id = v_second;
  v_message := NULL;
  BEGIN
    UPDATE application SET status = 'approved', decided_at = now() WHERE application_id = v_late;
  EXCEPTION WHEN raise_exception THEN
    v_message := SQLERRM;
  END;
  ASSERT v_message LIKE '%zaten sahiplendirilmiş%', 'T1: an adopted animal must be refused';
  SELECT COUNT(*) INTO v_count FROM adoption WHERE application_id = v_late;
  ASSERT v_count = 0, 'T1: a refused approval must not store an adoption';

  -- T1: a plain rejection changes nothing else
  UPDATE application SET status = 'rejected', decided_at = now() WHERE application_id = v_late;
  SELECT current_count INTO v_count FROM shelter WHERE shelter_id = v_shelter;
  ASSERT v_count = 1, 'T1: a rejection must not change the count';

  RAISE NOTICE 'test_triggers.sql: all checks passed';
END;
$$;

ROLLBACK;
