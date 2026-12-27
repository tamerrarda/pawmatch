-- PawMatch: SQL functions (Req 11). Run after 03_views_queries.sql.
-- Functions run with the caller's privileges, so the calling role needs
-- SELECT on every table read here (see 06_roles.sql).
SET client_encoding = 'UTF8';

DROP FUNCTION IF EXISTS fn_recommend_animals(INTEGER, INTEGER, INTEGER);
DROP FUNCTION IF EXISTS fn_shelter_report(INTEGER);
DROP FUNCTION IF EXISTS fn_user_application_history(INTEGER);        -- version without the status filter
DROP FUNCTION IF EXISTS fn_user_application_history(INTEGER, TEXT);


-- Req 11a: function with RECORD + CURSOR.
-- Scenario: a candidate picks a species and a maximum age; the 10 best matching
-- animals come back with a score (0-100) and the reason they are recommended.
-- Animals the candidate has already applied for are left out.
-- Score = mandatory vaccines done (max 40) + youth (max 30)
--       + time waiting in the shelter (max 30, reached after one year).
CREATE FUNCTION fn_recommend_animals(p_user_id INTEGER, p_species_id INTEGER, p_max_age INTEGER)
RETURNS TABLE (
  animal_id     INTEGER,
  animal_name   TEXT,
  age           INTEGER,
  shelter_name  TEXT,
  city          TEXT,
  vaccine_count INTEGER,
  score         INTEGER,
  reason        TEXT
)
LANGUAGE plpgsql
AS $$
DECLARE
  c_max_results CONSTANT INTEGER := 10;
  v_mandatory_total INTEGER;
  v_result_count    INTEGER := 0;
  rec RECORD;
  cur_animals CURSOR FOR
    SELECT m.*,
           ROUND(40.0 * m.mandatory_done / GREATEST(v_mandatory_total, 1)
               + 30.0 * (p_max_age - m.animal_age) / GREATEST(p_max_age, 1)
               + 30.0 * LEAST(m.waiting_days, 365) / 365) AS total_score
    FROM (
      SELECT a.animal_id AS id, a.name, a.age AS animal_age,
             sh.name AS shelter, sh.city AS shelter_city,
             GREATEST(CURRENT_DATE - a.intake_date, 0) AS waiting_days,
             (SELECT COUNT(*)
              FROM animal_vaccine av
              WHERE av.animal_id = a.animal_id) AS vaccines_done,
             (SELECT COUNT(*)
              FROM animal_vaccine av
              JOIN vaccine v ON v.vaccine_id = av.vaccine_id
              WHERE av.animal_id = a.animal_id AND v.is_mandatory) AS mandatory_done
      FROM animal a
      JOIN shelter sh ON sh.shelter_id = a.shelter_id
      WHERE a.status = 'in_shelter'
        AND a.species_id = p_species_id
        AND a.age <= p_max_age
        AND NOT EXISTS (SELECT 1
                        FROM application ap
                        WHERE ap.animal_id = a.animal_id
                          AND ap.user_id = p_user_id)
    ) m
    ORDER BY total_score DESC, m.waiting_days DESC, m.id;
BEGIN
  SELECT COUNT(*) INTO v_mandatory_total FROM vaccine v WHERE v.is_mandatory;

  OPEN cur_animals;
  LOOP
    FETCH cur_animals INTO rec;
    EXIT WHEN NOT FOUND OR v_result_count >= c_max_results;

    animal_id     := rec.id;
    animal_name   := rec.name;
    age           := rec.animal_age;
    shelter_name  := rec.shelter;
    city          := rec.shelter_city;
    vaccine_count := rec.vaccines_done;
    score         := rec.total_score;

    -- Build the explanation from whatever applies to this animal.
    reason := '';
    IF v_mandatory_total > 0 AND rec.mandatory_done = v_mandatory_total THEN
      reason := reason || 'Zorunlu aşıları tamam. ';
    END IF;
    IF rec.animal_age <= 1 THEN
      reason := reason || 'Henüz yavru. ';
    END IF;
    IF rec.waiting_days >= 180 THEN
      reason := reason || rec.waiting_days || ' gündür yuva bekliyor. ';
    END IF;
    IF reason = '' THEN
      reason := 'Seçtiğiniz tür ve yaşa uygun.';
    END IF;
    reason := TRIM(reason);

    v_result_count := v_result_count + 1;
    RETURN NEXT;
  END LOOP;
  CLOSE cur_animals;
END;
$$;


-- Req 11b: occupancy and adoption figures of one shelter.
-- Scenario: staff pick a shelter and see how full it is, how well it is doing
-- at rehoming animals and how much work is waiting for them.
CREATE FUNCTION fn_shelter_report(p_shelter_id INTEGER)
RETURNS TABLE (
  shelter_name           TEXT,
  city                   TEXT,
  capacity               INTEGER,
  current_count          INTEGER,
  occupancy_pct          NUMERIC,
  total_adoptions        INTEGER,
  adoptions_last_30_days INTEGER,
  pending_applications   INTEGER
)
LANGUAGE plpgsql
AS $$
DECLARE
  v_total   INTEGER;
  v_recent  INTEGER;
  v_pending INTEGER;
BEGIN
  SELECT COUNT(*),
         COUNT(*) FILTER (WHERE ad.adopted_at >= CURRENT_DATE - 30)
  INTO v_total, v_recent
  FROM adoption ad
  JOIN application ap ON ap.application_id = ad.application_id
  JOIN animal a       ON a.animal_id = ap.animal_id
  WHERE a.shelter_id = p_shelter_id;

  SELECT COUNT(*) INTO v_pending
  FROM application ap
  JOIN animal a ON a.animal_id = ap.animal_id
  WHERE a.shelter_id = p_shelter_id AND ap.status = 'pending';

  RETURN QUERY
  SELECT sh.name::TEXT, sh.city::TEXT, sh.capacity, sh.current_count,
         ROUND(100.0 * sh.current_count / sh.capacity, 1),
         v_total, v_recent, v_pending
  FROM shelter sh
  WHERE sh.shelter_id = p_shelter_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION '% numaralı barınak bulunamadı.', p_shelter_id;
  END IF;
END;
$$;


-- Req 11c: applications of one candidate, newest first.
-- Scenario: the candidate picks a status (pending, approved, rejected) and
-- follows the outcome of those applications; p_status NULL returns all of them.
-- The screen needs application_id and status to offer "Geri çek" on pending ones.
CREATE FUNCTION fn_user_application_history(p_user_id INTEGER, p_status TEXT)
RETURNS TABLE (
  application_id INTEGER,
  animal_name    TEXT,
  species_name   TEXT,
  shelter_name   TEXT,
  status         TEXT,
  applied_at     TIMESTAMPTZ,
  decided_at     TIMESTAMPTZ,
  note           TEXT
)
LANGUAGE plpgsql
AS $$
BEGIN
  RETURN QUERY
  SELECT ap.application_id, a.name::TEXT, s.name::TEXT, sh.name::TEXT,
         ap.status::TEXT, ap.applied_at::TIMESTAMPTZ, ap.decided_at::TIMESTAMPTZ, ap.note::TEXT
  FROM application ap
  JOIN animal a   ON a.animal_id = ap.animal_id
  JOIN species s  ON s.species_id = a.species_id
  JOIN shelter sh ON sh.shelter_id = a.shelter_id
  WHERE ap.user_id = p_user_id
    AND (p_status IS NULL OR ap.status = p_status)
  ORDER BY ap.applied_at DESC, ap.application_id DESC;
END;
$$;
