// Every SQL statement the interface runs, in one place.
// Section A mirrors ekip/API_CONTRACT.md word for word.
// Section B lists the supporting queries; API_CONTRACT.md documents them under
// "Arayüzün yardımcı sorguları".

// ---------- A. Contract (ekip/API_CONTRACT.md) ----------

// Req 13: login, run as pawmatch_app before SET ROLE.
// full_name is an addition to the contract (shown in the top bar).
export const LOGIN = `
  SELECT user_id, full_name, role, password_hash
  FROM app_user WHERE email = $1`;

// Req 4, 13: candidate sign-up, also run as pawmatch_app. role is left out on
// purpose: the column default makes every new account a candidate.
export const REGISTER = `
  INSERT INTO app_user (full_name, email, password_hash)
  VALUES ($1, $2, $3) RETURNING user_id, full_name, role`;

// Req 13: the role is read again on every request, also as pawmatch_app.
export const CURRENT_ROLE = `SELECT role FROM app_user WHERE user_id = $1`;

// Admin
// Req 4, 8, 12-T2: animal_id comes from animal_id_seq.
export const ADD_ANIMAL = `
  INSERT INTO animal (name, species_id, shelter_id, age, gender, intake_date)
  VALUES ($1, $2, $3, $4, $5, $6) RETURNING animal_id`;

// Req 4, 3, 12-T2: RESTRICT error if the animal has applications.
export const DELETE_ANIMAL = `DELETE FROM animal WHERE animal_id = $1`;

// Req 4, 12-T1
export const DECIDE_APPLICATION = `
  UPDATE application SET status = $2, decided_at = now()
  WHERE application_id = $1`;

// Req 4
export const ADD_HEALTH_RECORD = `
  INSERT INTO health_record (animal_id, record_no, record_date, description, vet_name)
  VALUES ($1, (SELECT COALESCE(MAX(record_no), 0) + 1 FROM health_record WHERE animal_id = $1), $2, $3, $4)`;

// Req 4, 13: makes a candidate an admin. Someone with a pending application is
// refused, otherwise they could approve their own application (12-T5 also checks it).
export const PROMOTE_USER = `
  UPDATE app_user SET role = 'admin'
  WHERE user_id = $1 AND role = 'candidate'
    AND NOT EXISTS (SELECT 1 FROM application
                    WHERE user_id = $1 AND status = 'pending')
  RETURNING full_name`;

// Vaccination status: one row per animal and vaccine; a repeat breaks the primary key.
export const ADD_ANIMAL_VACCINE = `
  INSERT INTO animal_vaccine (animal_id, vaccine_id, applied_date)
  VALUES ($1, $2, $3)`;

export const UPDATE_HEALTH_RECORD = `
  UPDATE health_record SET description = $3
  WHERE animal_id = $1 AND record_no = $2`;

// Req 9: animals in the shelters that have not had vaccine $1 (EXCEPT).
// Same statement as missing_vaccine in sql/03_views_queries.sql.
export const MISSING_VACCINE = `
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
  ORDER BY a.intake_date, a.animal_id`;

// Req 10: adoptions per species with average wait, HAVING COUNT(*) >= $1.
// Same statement as species_stats in sql/03_views_queries.sql.
export const SPECIES_STATS = `
  SELECT s.name AS species_name,
         COUNT(*) AS adoptions,
         ROUND(AVG(ad.adopted_at::date - a.intake_date), 1) AS avg_wait_days
  FROM adoption ad
  JOIN application ap ON ap.application_id = ad.application_id
  JOIN animal a       ON a.animal_id = ap.animal_id
  JOIN species s      ON s.species_id = a.species_id
  GROUP BY s.species_id, s.name
  HAVING COUNT(*) >= $1
  ORDER BY adoptions DESC, avg_wait_days`;

// Req 11b
export const SHELTER_REPORT = `SELECT * FROM fn_shelter_report($1)`;

// Candidate
// Req 6: paginated ($1 = page size, $2 = offset); the seed holds about 500 animals.
export const ADOPTABLE_ANIMALS = `
  SELECT * FROM v_adoptable_animals
  ORDER BY animal_id
  LIMIT $1 OFFSET $2`;

// Req 6: total for the home page counter and pager.
export const COUNT_ADOPTABLE = `SELECT COUNT(*)::int AS total FROM v_adoptable_animals`;

// Req 5, 7: uses idx_animal_species_age.
export const SEARCH_ANIMALS = `
  SELECT * FROM v_adoptable_animals
  WHERE species_id = $1 AND age BETWEEN $2 AND $3`;

// Req 11a: (user_id, species_id, max_age)
export const RECOMMEND_ANIMALS = `SELECT * FROM fn_recommend_animals($1, $2, $3)`;

// Req 4
export const APPLY = `
  INSERT INTO application (user_id, animal_id, note)
  VALUES ($1, $2, $3) RETURNING application_id`;

// Req 4
export const WITHDRAW_APPLICATION = `
  DELETE FROM application
  WHERE application_id = $1 AND user_id = $2 AND status = 'pending'`;

// Req 11c: (user_id, status); status NULL returns every application.
export const APPLICATION_HISTORY = `SELECT * FROM fn_user_application_history($1, $2)`;

// ---------- B. Supporting queries (API_CONTRACT.md: Arayüzün yardımcı sorguları) ----------

export const LIST_SPECIES = `SELECT species_id, name FROM species ORDER BY name`;

export const LIST_SHELTERS = `
  SELECT shelter_id, name, city, capacity, current_count,
         ROUND(100.0 * current_count / capacity, 1) AS occupancy_pct
  FROM shelter ORDER BY name`;

export const LIST_VACCINES = `SELECT vaccine_id, name, is_mandatory FROM vaccine ORDER BY name`;

export const COUNT_ANIMALS = `SELECT COUNT(*)::int AS total FROM animal`;

export const LIST_ANIMALS = `
  SELECT a.animal_id, a.name, s.name AS species, sh.name AS shelter,
         a.age, a.gender, a.status, a.intake_date
  FROM animal a
  JOIN species s ON s.species_id = a.species_id
  JOIN shelter sh ON sh.shelter_id = a.shelter_id
  ORDER BY a.animal_id DESC
  LIMIT $1 OFFSET $2`;

export const GET_ANIMAL = `
  SELECT a.animal_id, a.name, s.name AS species, a.age, a.status
  FROM animal a JOIN species s ON s.species_id = a.species_id
  WHERE a.animal_id = $1`;

export const LIST_HEALTH_RECORDS = `
  SELECT record_no, record_date, description, vet_name
  FROM health_record WHERE animal_id = $1 ORDER BY record_no DESC`;

// Every vaccine with its date for one animal; applied_date is NULL when missing.
export const LIST_ANIMAL_VACCINES = `
  SELECT v.vaccine_id, v.name, v.is_mandatory, av.applied_date
  FROM vaccine v
  LEFT JOIN animal_vaccine av ON av.vaccine_id = v.vaccine_id AND av.animal_id = $1
  ORDER BY v.is_mandatory DESC, v.name`;

export const LIST_APPLICATIONS = `
  SELECT ap.application_id, ap.status, ap.applied_at, ap.decided_at, ap.note,
         u.full_name AS applicant, a.animal_id, a.name AS animal
  FROM application ap
  JOIN app_user u ON u.user_id = ap.user_id
  JOIN animal a ON a.animal_id = ap.animal_id
  WHERE ($1::text IS NULL OR ap.status = $1)
  ORDER BY (ap.status = 'pending') DESC, ap.applied_at DESC`;

export const COUNT_PENDING = `SELECT COUNT(*)::int AS total FROM application WHERE status = 'pending'`;

// Staff first, then the newest accounts. $1 = part of the name or e-mail, '' for everyone.
export const LIST_USERS = `
  SELECT u.user_id, u.full_name, u.email, u.role,
         COUNT(ap.application_id)::int AS pending_count
  FROM app_user u
  LEFT JOIN application ap ON ap.user_id = u.user_id AND ap.status = 'pending'
  WHERE u.full_name ILIKE '%' || $1 || '%' OR u.email ILIKE '%' || $1 || '%'
  GROUP BY u.user_id, u.full_name, u.email, u.role
  ORDER BY (u.role = 'admin') DESC, u.user_id DESC`;
