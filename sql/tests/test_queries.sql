-- Tests for the view and queries in sql/03_views_queries.sql (Req 5, 6, 9, 10).
-- Run after all sql/0*.sql files:
--   psql -v ON_ERROR_STOP=1 -d pawmatch -f sql/tests/test_queries.sql
-- The script adds its own rows and rolls everything back at the end
-- (only sequence numbers move on). A failed check stops it with an error.
-- The queries are repeated here; if one changes in 03, change it here too.
SET client_encoding = 'UTF8';
BEGIN;

DO $$
DECLARE
  v_species INTEGER;
  v_rare    INTEGER;
  v_shelter INTEGER;
  v_vaccine INTEGER;
  v_other   INTEGER;
  v_user    INTEGER;
  v_young   INTEGER;
  v_middle  INTEGER;
  v_old     INTEGER;
  v_lone    INTEGER;
  v_count   INTEGER;
  v_ids     INTEGER[];
  rec       RECORD;
BEGIN
  -- Fixtures: three animals of one species, one of another
  INSERT INTO species (name) VALUES ('Test Türü') RETURNING species_id INTO v_species;
  INSERT INTO species (name) VALUES ('Nadir Test Türü') RETURNING species_id INTO v_rare;
  INSERT INTO shelter (name, city, capacity) VALUES ('Test Barınağı', 'Test Şehri', 10)
    RETURNING shelter_id INTO v_shelter;
  INSERT INTO vaccine (name) VALUES ('Test Aşısı') RETURNING vaccine_id INTO v_vaccine;
  INSERT INTO vaccine (name) VALUES ('Diğer Test Aşısı') RETURNING vaccine_id INTO v_other;
  INSERT INTO app_user (full_name, email, password_hash, role)
    VALUES ('Test Aday', 'test.aday@example.com', 'x', 'candidate') RETURNING user_id INTO v_user;
  INSERT INTO animal (name, species_id, shelter_id, age, gender, intake_date)
    VALUES ('Yavru', v_species, v_shelter, 1, 'female', CURRENT_DATE - 10) RETURNING animal_id INTO v_young;
  INSERT INTO animal (name, species_id, shelter_id, age, gender, intake_date)
    VALUES ('Orta', v_species, v_shelter, 3, 'male', CURRENT_DATE - 20) RETURNING animal_id INTO v_middle;
  INSERT INTO animal (name, species_id, shelter_id, age, gender, intake_date)
    VALUES ('Yaşlı', v_species, v_shelter, 9, 'male', CURRENT_DATE - 40) RETURNING animal_id INTO v_old;
  INSERT INTO animal (name, species_id, shelter_id, age, gender, intake_date)
    VALUES ('Yalnız', v_rare, v_shelter, 3, 'male', CURRENT_DATE - 5) RETURNING animal_id INTO v_lone;

  -- Req 6: the view gives the columns the animal card reads
  SELECT * INTO rec FROM v_adoptable_animals WHERE animal_id = v_young;
  ASSERT rec.name = 'Yavru' AND rec.species_id = v_species AND rec.species_name = 'Test Türü'
     AND rec.age = 1 AND rec.gender = 'female'
     AND rec.shelter_name = 'Test Barınağı' AND rec.city = 'Test Şehri', 'view: wrong details';

  -- Req 5: both ends of the age range are included, other species are not
  SELECT array_agg(animal_id ORDER BY animal_id) INTO v_ids
  FROM v_adoptable_animals WHERE species_id = v_species AND age BETWEEN 1 AND 3;
  ASSERT v_ids = ARRAY[v_young, v_middle], 'search: expected the animals aged 1 and 3';
  SELECT COUNT(*) INTO v_count
  FROM v_adoptable_animals WHERE species_id = v_species AND age BETWEEN 4 AND 8;
  ASSERT v_count = 0, 'search: no animal is between 4 and 8';

  -- Req 9: only the chosen vaccine counts; longest-waiting animal first
  INSERT INTO animal_vaccine (animal_id, vaccine_id, applied_date) VALUES
    (v_young, v_vaccine, CURRENT_DATE), (v_middle, v_other, CURRENT_DATE);
  SELECT array_agg(m.animal_id ORDER BY m.position) INTO v_ids
  FROM (
    SELECT a.animal_id, a.shelter_id, row_number() OVER (ORDER BY a.intake_date, a.animal_id) AS position
    FROM (
      SELECT animal_id FROM animal WHERE status = 'in_shelter'
      EXCEPT
      SELECT animal_id FROM animal_vaccine WHERE vaccine_id = v_vaccine
    ) AS missing
    JOIN animal a ON a.animal_id = missing.animal_id
  ) m
  WHERE m.shelter_id = v_shelter;
  ASSERT v_ids = ARRAY[v_old, v_middle, v_lone], 'missing vaccine: wrong animals or order';

  -- An adopted animal leaves the view and the vaccine list
  INSERT INTO application (user_id, animal_id) VALUES (v_user, v_middle), (v_user, v_old), (v_user, v_lone);
  UPDATE application SET status = 'approved', decided_at = now() WHERE user_id = v_user;
  SELECT array_agg(animal_id) INTO v_ids FROM v_adoptable_animals WHERE shelter_name = 'Test Barınağı';
  ASSERT v_ids = ARRAY[v_young], 'view: adopted animals must be left out';
  SELECT COUNT(*) INTO v_count
  FROM (
    SELECT animal_id FROM animal WHERE status = 'in_shelter'
    EXCEPT
    SELECT animal_id FROM animal_vaccine WHERE vaccine_id = v_vaccine
  ) AS missing
  WHERE animal_id IN (v_middle, v_old, v_lone);
  ASSERT v_count = 0, 'missing vaccine: adopted animals must be left out';

  -- Req 10: two adoptions after 20 and 40 days; HAVING hides the species with one
  SELECT COUNT(*) INTO v_count
  FROM (
    SELECT s.species_id
    FROM adoption ad
    JOIN application ap ON ap.application_id = ad.application_id
    JOIN animal a       ON a.animal_id = ap.animal_id
    JOIN species s      ON s.species_id = a.species_id
    GROUP BY s.species_id, s.name
    HAVING COUNT(*) >= 2
  ) AS stats
  WHERE species_id = v_rare;
  ASSERT v_count = 0, 'stats: a species below the limit must be hidden';

  SELECT s.name AS species_name, COUNT(*) AS adoptions,
         ROUND(AVG(ad.adopted_at::date - a.intake_date), 1) AS avg_wait_days
  INTO rec
  FROM adoption ad
  JOIN application ap ON ap.application_id = ad.application_id
  JOIN animal a       ON a.animal_id = ap.animal_id
  JOIN species s      ON s.species_id = a.species_id
  WHERE s.species_id = v_species
  GROUP BY s.species_id, s.name
  HAVING COUNT(*) >= 2;
  ASSERT rec.species_name = 'Test Türü' AND rec.adoptions = 2 AND rec.avg_wait_days = 30.0,
    'stats: expected 2 adoptions and an average of 30 days';

  RAISE NOTICE 'test_queries.sql: all checks passed';
END;
$$;

ROLLBACK;
