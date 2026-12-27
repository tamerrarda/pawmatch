-- PawMatch: triggers (Req 12). Run after 02_seed.sql, which writes
-- current_count and adoption rows itself.
-- Messages are in Turkish because the interface shows them as they are:
-- RAISE NOTICE as "Sistem bildirimi", RAISE EXCEPTION as an error.
SET client_encoding = 'UTF8';


-- Req 12, T1: runs when staff approve or reject an application.
-- Approval: the animal becomes 'adopted', the shelter count drops, an adoption
-- row is stored with the new occupancy rate (percent), and the other pending
-- applications for the same animal are rejected.
-- A decision is final: changing it later would leave the adoption row and the
-- shelter count wrong.
CREATE OR REPLACE FUNCTION trgf_application_approved()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  v_animal   RECORD;
  v_shelter  RECORD;
  v_rate     NUMERIC;
  v_rejected INTEGER;
BEGIN
  IF OLD.status <> 'pending' THEN
    RAISE EXCEPTION '% numaralı başvuru daha önce karara bağlanmış, değiştirilemez.', OLD.application_id;
  END IF;

  -- Rejections (including the automatic ones below) need no further work.
  IF NEW.status <> 'approved' THEN
    RETURN NEW;
  END IF;

  -- The status condition makes sure an animal is adopted only once, even if
  -- two applications for it are approved at the same time.
  UPDATE animal SET status = 'adopted'
  WHERE animal_id = NEW.animal_id AND status = 'in_shelter'
  RETURNING name, shelter_id INTO v_animal;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Bu hayvan zaten sahiplendirilmiş, başvuru onaylanamaz.';
  END IF;

  UPDATE shelter SET current_count = current_count - 1
  WHERE shelter_id = v_animal.shelter_id
  RETURNING name, current_count, capacity INTO v_shelter;

  v_rate := ROUND(100.0 * v_shelter.current_count / v_shelter.capacity, 1);

  INSERT INTO adoption (application_id, adopted_at, occupancy_rate_after)
  VALUES (NEW.application_id, now(), v_rate);

  UPDATE application SET status = 'rejected', decided_at = now()
  WHERE animal_id = NEW.animal_id
    AND application_id <> NEW.application_id
    AND status = 'pending';
  GET DIAGNOSTICS v_rejected = ROW_COUNT;

  RAISE NOTICE '% sahiplendirildi. % doluluğu: %/% (%%%).',
    v_animal.name, v_shelter.name, v_shelter.current_count, v_shelter.capacity, v_rate;
  IF v_rejected > 0 THEN
    RAISE NOTICE 'Aynı hayvan için bekleyen % başvuru otomatik reddedildi.', v_rejected;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_application_approved ON application;
CREATE TRIGGER trg_application_approved
AFTER UPDATE OF status ON application
FOR EACH ROW
WHEN (NEW.status IS DISTINCT FROM OLD.status)
EXECUTE FUNCTION trgf_application_approved();


-- Req 12, T2: keeps shelter.current_count right when staff add or delete an
-- animal, and refuses a new animal when the shelter is full.
CREATE OR REPLACE FUNCTION trgf_animal_shelter_count()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  v_shelter RECORD;
BEGIN
  IF TG_OP = 'INSERT' THEN
    -- An animal recorded as already adopted takes no place in the shelter.
    IF NEW.status <> 'in_shelter' THEN
      RETURN NEW;
    END IF;

    UPDATE shelter SET current_count = current_count + 1
    WHERE shelter_id = NEW.shelter_id AND current_count < capacity
    RETURNING name, current_count, capacity INTO v_shelter;

    IF NOT FOUND THEN
      SELECT name, current_count, capacity INTO v_shelter
      FROM shelter WHERE shelter_id = NEW.shelter_id;
      IF FOUND THEN
        RAISE EXCEPTION '% dolu (%/%), yeni hayvan eklenemez.',
          v_shelter.name, v_shelter.current_count, v_shelter.capacity;
      END IF;
      RETURN NEW;   -- unknown shelter: the foreign key reports it
    END IF;

    RAISE NOTICE '% barınağa eklendi. % doluluğu: %/% (%%%).',
      NEW.name, v_shelter.name, v_shelter.current_count, v_shelter.capacity,
      ROUND(100.0 * v_shelter.current_count / v_shelter.capacity, 1);
    RETURN NEW;
  END IF;

  -- DELETE: an adopted animal has already left the count (T1).
  -- If the foreign key then refuses the delete, this update is rolled back too.
  IF OLD.status = 'in_shelter' THEN
    UPDATE shelter SET current_count = current_count - 1
    WHERE shelter_id = OLD.shelter_id
    RETURNING name, current_count, capacity INTO v_shelter;

    RAISE NOTICE '% kaydı silindi. % doluluğu: %/% (%%%).',
      OLD.name, v_shelter.name, v_shelter.current_count, v_shelter.capacity,
      ROUND(100.0 * v_shelter.current_count / v_shelter.capacity, 1);
  END IF;
  RETURN OLD;
END;
$$;

DROP TRIGGER IF EXISTS trg_animal_shelter_count ON animal;
CREATE TRIGGER trg_animal_shelter_count
BEFORE INSERT OR DELETE ON animal
FOR EACH ROW
EXECUTE FUNCTION trgf_animal_shelter_count();


-- Req 12, T3: runs when a candidate applies. The candidate's page may still
-- show an animal that has been adopted in the meantime; without this check the
-- application would stay pending although it can never be approved.
-- An application sent at the very moment of the approval can still get in;
-- T1 then refuses to approve it.
CREATE OR REPLACE FUNCTION trgf_application_animal_available()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM animal
             WHERE animal_id = NEW.animal_id AND status = 'adopted') THEN
    RAISE EXCEPTION 'Bu hayvan sahiplendirilmiş, yeni başvuru yapılamaz.';
  END IF;
  RETURN NEW;   -- unknown animal: the foreign key reports it
END;
$$;

DROP TRIGGER IF EXISTS trg_application_animal_available ON application;
CREATE TRIGGER trg_application_animal_available
BEFORE INSERT ON application
FOR EACH ROW
EXECUTE FUNCTION trgf_application_animal_available();


-- Req 12, 13, T4: only candidates can apply. Together with T5 it makes sure that
-- no admin has a pending application, which they could approve themselves.
-- FOR SHARE makes an application and a promotion of the same user wait for each
-- other, so the rule also holds when both arrive at the same moment.
-- SECURITY DEFINER: runs with the owner's privileges, because candidate_role can
-- neither read nor lock app_user. The fixed search_path keeps that safe.
CREATE OR REPLACE FUNCTION trgf_check_applicant()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
  v_role TEXT;
BEGIN
  SELECT role INTO v_role FROM public.app_user
  WHERE user_id = NEW.user_id FOR SHARE;
  IF v_role <> 'candidate' THEN
    RAISE EXCEPTION 'Yalnızca adaylar başvuru yapabilir.';
  END IF;
  RETURN NEW;   -- unknown user: the foreign key reports it
END;
$$;
REVOKE ALL ON FUNCTION trgf_check_applicant() FROM PUBLIC;

DROP TRIGGER IF EXISTS trg_check_applicant ON application;
CREATE TRIGGER trg_check_applicant
BEFORE INSERT OR UPDATE OF user_id ON application
FOR EACH ROW
EXECUTE FUNCTION trgf_check_applicant();


-- Req 12, 13, T5: a candidate with a pending application cannot become an admin.
-- The UPDATE has locked the user row by now, so this query also sees an
-- application that was committed while the UPDATE was waiting for T4's lock.
CREATE OR REPLACE FUNCTION trgf_check_promotion()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM application
             WHERE user_id = NEW.user_id AND status = 'pending') THEN
    RAISE EXCEPTION 'Bekleyen başvurusu olan aday admin yapılamaz.';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_check_promotion ON app_user;
CREATE TRIGGER trg_check_promotion
BEFORE UPDATE OF role ON app_user
FOR EACH ROW
WHEN (OLD.role = 'candidate' AND NEW.role = 'admin')
EXECUTE FUNCTION trgf_check_promotion();
