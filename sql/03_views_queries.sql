-- PawMatch: view and the queries behind the interface (Req 5, 6, 9, 10).
-- Run after 02_seed.sql. The interface runs the same statements from
-- app/src/queries.js; if one changes, change the other too.
-- PREPARE checks each query against the schema and prints nothing. To try one,
-- run its PREPARE and then the EXECUTE line above it in the same session.
SET client_encoding = 'UTF8';


-- Req 6: view.
-- Scenario: the candidate's home page shows every animal waiting for a home,
-- with its shelter and city. species_id and age are included for the search.
-- OR REPLACE keeps the privileges from 06_roles.sql when this file is rerun.
CREATE OR REPLACE VIEW v_adoptable_animals AS
SELECT a.animal_id, a.name, a.species_id, s.name AS species_name, a.age, a.gender,
       sh.name AS shelter_name, sh.city
FROM animal a
JOIN species s  ON s.species_id = a.species_id
JOIN shelter sh ON sh.shelter_id = a.shelter_id
WHERE a.status = 'in_shelter';


-- Req 5, 7: search by values the user enters.
-- Scenario: the candidate looks for a species within an age range. PostgreSQL
-- opens the view and searches animal with idx_animal_species_age.
-- Parameters: species_id, smallest age, largest age.
-- EXECUTE search_animals(2, 1, 3);
PREPARE search_animals (INTEGER, INTEGER, INTEGER) AS
SELECT * FROM v_adoptable_animals
WHERE species_id = $1 AND age BETWEEN $2 AND $3;


-- Req 9: EXCEPT.
-- Scenario: staff pick a vaccine and get the animals in the shelters that have
-- not had it, longest-waiting first, with the shelter to visit.
-- All animals in a shelter EXCEPT those that have had the vaccine.
-- Parameter: vaccine_id.
-- EXECUTE missing_vaccine(1);
PREPARE missing_vaccine (INTEGER) AS
SELECT a.animal_id, a.name, s.name AS species_name, a.age,
       sh.name AS shelter_name, sh.city, a.intake_date
FROM (
  SELECT animal_id FROM animal WHERE status = 'in_shelter'
  EXCEPT
  SELECT animal_id FROM animal_vaccine WHERE vaccine_id = $1
) AS missing
JOIN animal a   ON a.animal_id = missing.animal_id
JOIN species s  ON s.species_id = a.species_id
JOIN shelter sh ON sh.shelter_id = a.shelter_id
ORDER BY a.intake_date, a.animal_id;


-- Req 10: aggregate functions + HAVING.
-- Scenario: staff see which species find a home most often and how long they
-- wait for it. HAVING hides species with too few adoptions for a fair average.
-- Parameter: smallest number of adoptions.
-- EXECUTE species_stats(5);
PREPARE species_stats (INTEGER) AS
SELECT s.name AS species_name,
       COUNT(*) AS adoptions,
       ROUND(AVG(ad.adopted_at::date - a.intake_date), 1) AS avg_wait_days
FROM adoption ad
JOIN application ap ON ap.application_id = ad.application_id
JOIN animal a       ON a.animal_id = ap.animal_id
JOIN species s      ON s.species_id = a.species_id
GROUP BY s.species_id, s.name
HAVING COUNT(*) >= $1
ORDER BY adoptions DESC, avg_wait_days;


DEALLOCATE search_animals;
DEALLOCATE missing_vaccine;
DEALLOCATE species_stats;
