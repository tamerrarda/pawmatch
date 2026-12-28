-- PawMatch: sample data (Req 1). Run after 01_schema.sql.
-- Every table gets at least 10 rows; animal gets 600, so that the search
-- really uses idx_animal_species_age (Req 7).
-- Running it again deletes all rows and loads the same data. Dates are counted
-- back from today, so "last 30 days" figures never go stale.
--
-- Demo accounts (animals, candidates and .test addresses are made up):
--   staff:     admin@pawmatch.test / admin123
--   staff:     tamerarda@gmail.com / Baran16Arceken
--   candidate: aday@pawmatch.test  / aday123
-- The other staff use admin123, the other candidates aday123.
SET client_encoding = 'UTF8';

BEGIN;

-- The triggers do not exist yet on a first load. On a later rerun they must
-- stay out of the way: this file writes counts and adoptions itself.
ALTER TABLE animal DISABLE TRIGGER USER;
ALTER TABLE application DISABLE TRIGGER USER;

TRUNCATE adoption, application, app_user, animal_vaccine, vaccine,
         health_record, animal, species, shelter RESTART IDENTITY;
ALTER SEQUENCE animal_id_seq RESTART;

-- Repeatable "random" number in [0, 1): the same row and label always give the
-- same value, so everyone in the team gets the same data.
CREATE FUNCTION pg_temp.seed_random(p_row INTEGER, p_label TEXT)
RETURNS NUMERIC
LANGUAGE sql IMMUTABLE
AS $$
  SELECT ('x' || substr(md5(p_label || p_row), 1, 7))::bit(28)::int / 268435456.0;
$$;


-- ---------- Lists ----------

INSERT INTO shelter (name, city, capacity) VALUES
  ('Umut Patileri Barınağı',   'İstanbul',  95),
  ('Sıcak Yuva Barınağı',      'Ankara',    80),
  ('Mavi Pati Barınağı',       'İzmir',     75),
  ('Yeşil Vadi Barınağı',      'Bursa',     60),
  ('Güneşli Bahçe Barınağı',   'Antalya',   70),
  ('Dost Eller Barınağı',      'Adana',     50),
  ('Can Dostlar Barınağı',     'Eskişehir', 65),
  ('Karadeniz Pati Barınağı',  'Trabzon',   45),
  ('Bozkır Dostları Barınağı', 'Konya',     60),
  ('Zeytindalı Barınağı',      'Muğla',     40),
  ('Kordon Pati Barınağı',     'Çanakkale', 55),
  ('Küçük Dostlar Barınağı',   'Samsun',    50);

INSERT INTO species (name) VALUES
  ('Köpek'), ('Kedi'), ('Tavşan'), ('Hamster'), ('Ginepig'), ('Gelincik'),
  ('Çinçilla'), ('Keçi'), ('Koyun'), ('Eşek'), ('At');

INSERT INTO vaccine (name, is_mandatory) VALUES
  ('Kuduz',               TRUE),
  ('Karma',               TRUE),
  ('İç-dış parazit',      TRUE),
  ('Leptospiroz',         FALSE),
  ('Tetanos',             FALSE),
  ('Bordetella',          FALSE),
  ('Parvovirüs',          FALSE),
  ('Pastörella',          FALSE),
  ('İnfluenza',           FALSE),
  ('Mantar',              FALSE),
  ('Klostridyum',         FALSE);

-- Passwords are stored as bcrypt hashes only (Req 13: login).
INSERT INTO app_user (full_name, email, password_hash, role)
SELECT full_name, email, '$2b$10$EY6chQufYg2X81XpI3Sf6eZQYyGTv0Yca27jsNKBFUWPe3XEuZvWC', 'admin'
FROM (VALUES
  ('Selin Aksoy',  'admin@pawmatch.test'),
  ('Murat Ergin',  'murat.ergin@pawmatch.test'),
  ('Derya Uçar',   'derya.ucar@pawmatch.test')
) AS staff (full_name, email);

INSERT INTO app_user (full_name, email, password_hash, role)
VALUES ('Deniz Yılmaz', 'aday@pawmatch.test',
        '$2b$10$nlaoCdp//sQ6nTi7ioF98OhqG.hcJr/1q71DNFxTY5J6rQ/hqrOIS', 'candidate');

-- 56 more candidates. The e-mail is the name in lower case ASCII letters.
INSERT INTO app_user (full_name, email, password_hash, role)
SELECT first_name || ' ' || last_name,
       lower(translate(first_name || '.' || last_name, 'ÇĞİÖŞÜçğıöşü', 'CGIOSUcgiosu')) || '@pawmatch.test',
       '$2b$10$nlaoCdp//sQ6nTi7ioF98OhqG.hcJr/1q71DNFxTY5J6rQ/hqrOIS',
       'candidate'
FROM generate_series(0, 55) AS n
CROSS JOIN LATERAL (SELECT
  (ARRAY['Ayşe','Mehmet','Zeynep','Emre','Elif','Can','Merve','Burak','Ceren','Kerem','Esra','Onur','İrem','Tolga',
         'Büşra','Serkan','Gizem','Hakan','Pınar','Umut','Seda','Barış','Aslı','Kaan','Melis','Volkan','Ebru','Arda'])[n % 28 + 1] AS first_name,
  (ARRAY['Kaya','Demir','Şahin','Çelik','Yıldız','Öztürk','Aydın','Arslan','Doğan','Kılıç','Koç','Kurt','Özkan',
         'Şimşek','Polat','Korkmaz','Erdoğan','Güneş','Tekin'])[n % 19 + 1] AS last_name
) AS names;

-- Team account. Added last, so the ids of the accounts above stay the same.
INSERT INTO app_user (full_name, email, password_hash, role)
VALUES ('Tamer Arda', 'tamerarda@gmail.com',
        '$2b$10$JXrl1Kk0bsRMhi50PirSGedvftl0TZ7/S6JhujgKMQ92LJv9ngPrO', 'admin');


-- ---------- Animals ----------

-- One row per animal to create. "_ago" columns are days before today.
CREATE TEMP TABLE seed_animal ON COMMIT DROP AS
WITH species_plan (name, share_from, share_to, max_age) AS (VALUES
  -- share: which part of [0, 1) belongs to the species (dogs 30%, cats 28%, ...)
  ('Köpek',    0.00, 0.30, 15), ('Kedi',  0.30, 0.58, 17), ('Tavşan',   0.58, 0.67,  9),
  ('Hamster',  0.67, 0.74,  3), ('Ginepig', 0.74, 0.79, 7), ('Gelincik', 0.79, 0.83, 8),
  ('Çinçilla', 0.83, 0.87, 14), ('Keçi',  0.87, 0.91, 13), ('Koyun',    0.91, 0.95, 11),
  ('Eşek',     0.95, 0.98, 26), ('At',    0.98, 1.00, 26)
),
shelter_plan AS (   -- bigger shelters receive more animals
  SELECT shelter_id,
         1.0 * (SUM(capacity) OVER (ORDER BY shelter_id) - capacity) / SUM(capacity) OVER () AS share_from,
         1.0 * SUM(capacity) OVER (ORDER BY shelter_id) / SUM(capacity) OVER () AS share_to
  FROM shelter
),
base AS (
  SELECT n, s.species_id, sh.shelter_id,
         -- squared, so young animals are more common than old ones
         floor(sp.max_age * power(pg_temp.seed_random(n, 'age'), 2))::int AS age
  FROM generate_series(1, 600) AS n
  JOIN species_plan sp ON pg_temp.seed_random(n, 'species') >= sp.share_from
                      AND pg_temp.seed_random(n, 'species') <  sp.share_to
  JOIN species s       ON s.name = sp.name
  JOIN shelter_plan sh ON pg_temp.seed_random(n, 'shelter') >= sh.share_from
                      AND pg_temp.seed_random(n, 'shelter') <  sh.share_to
),
arrived AS (
  -- An animal cannot have waited longer than it has lived.
  SELECT base.*, 3 + floor(pg_temp.seed_random(n, 'intake') * LEAST(700, age * 365 + 300))::int AS intake_ago
  FROM base
)
SELECT arrived.*,
       (ARRAY['Pamuk','Zeytin','Boncuk','Karamel','Tarçın','Fındık','Duman','Limon','Badem','Çakıl','Bulut','Kömür',
              'Paşa','Maviş','Fıstık','Lokum','Mırnav','Şeker','Gölge','Zıpzıp','Kestane','Yumak','Biber','Leblebi',
              'Karabaş','Prenses','Minnoş','Cesur','Tekir','Bal','Susam','Poyraz','Nohut','Yıldız','Pati','Mercan',
              'Ceviz','Köpük','Simit','Benek','Uğur','Zencefil','Ateş','Papatya','Gofret','Kuki','Toprak','Çiko',
              'Vişne','Rüzgar','Patik','Safran','Misket','Dost','Kaymak','Şans','Pofuduk','Defne','Tofu','Kakao'])
         [floor(pg_temp.seed_random(n, 'name') * 60)::int + 1] AS name,
       CASE WHEN pg_temp.seed_random(n, 'gender') < 0.5 THEN 'male' ELSE 'female' END AS gender,
       -- About one in six has been adopted, at least 20 days after it arrived.
       CASE WHEN intake_ago >= 30 AND pg_temp.seed_random(n, 'adopted') < 0.18
            THEN 1 + floor(pg_temp.seed_random(n, 'adopted_ago') * (intake_ago - 20))::int
       END AS adopted_ago
FROM arrived;

-- Req 8: animal_id is left out, so it comes from animal_id_seq.
-- Ordered by arrival: a higher number means a newer animal.
INSERT INTO animal (name, species_id, shelter_id, age, gender, status, intake_date)
SELECT name, species_id, shelter_id, age, gender,
       CASE WHEN adopted_ago IS NULL THEN 'in_shelter' ELSE 'adopted' END,
       CURRENT_DATE - intake_ago
FROM seed_animal
ORDER BY intake_ago DESC, n;

-- The same order gives each plan row the number its animal received.
ALTER TABLE seed_animal ADD COLUMN animal_id INTEGER;
UPDATE seed_animal sa SET animal_id = numbered.animal_id
FROM (SELECT n, row_number() OVER (ORDER BY intake_ago DESC, n) AS animal_id FROM seed_animal) AS numbered
WHERE numbered.n = sa.n;


-- ---------- Vaccines and health records ----------

-- Given within two weeks of arrival. Adopted animals have every mandatory
-- vaccine; some of the others are missing one, which the vaccine screen shows.
INSERT INTO animal_vaccine (animal_id, vaccine_id, applied_date)
SELECT sa.animal_id, v.vaccine_id,
       CURRENT_DATE - GREATEST(sa.intake_ago - 1 - floor(pg_temp.seed_random(sa.n, 'vaccine day' || v.vaccine_id) * 14)::int, 0)
FROM seed_animal sa
CROSS JOIN vaccine v
WHERE pg_temp.seed_random(sa.n, 'vaccine' || v.vaccine_id)
      < CASE WHEN NOT v.is_mandatory THEN 0.35
             WHEN sa.adopted_ago IS NOT NULL THEN 1
             ELSE 0.85 END;

-- Record 1 is the examination on arrival; up to two more follow while the
-- animal is in the shelter.
INSERT INTO health_record (animal_id, record_no, record_date, description, vet_name)
SELECT animal_id,
       row_number() OVER (PARTITION BY animal_id ORDER BY days_ago DESC, visit),
       CURRENT_DATE - days_ago,
       CASE WHEN visit = 0 THEN
         (ARRAY['Kabul muayenesi yapıldı, genel durumu iyi.',
                'Kabul muayenesi yapıldı, hafif zayıf; besleyici mama önerildi.',
                'Kabul muayenesi yapıldı, tüylerinde matlaşma var, takip edilecek.',
                'Kabul muayenesi yapıldı, ürkek ama sağlıklı.'])
           [floor(pg_temp.seed_random(n, 'arrival') * 4)::int + 1]
       ELSE
         (ARRAY['Kısırlaştırma operasyonu yapıldı, sorunsuz geçti.',
                'Kulak enfeksiyonu tedavi edildi, damla verildi.',
                'Diş kontrolü ve temizliği yapıldı.',
                'Ön patisindeki kesik temizlendi ve pansuman yapıldı.',
                'Kan tahlili yapıldı, değerleri normal.',
                'Göz akıntısı için damla başlandı.',
                'Kilo kontrolü yapıldı, ideal kilosunda.',
                'Deri döküntüsü için krem tedavisi uygulandı.',
                'Sindirim sorunu için diyet mama başlandı.',
                'Rutin kontrol yapıldı, sağlık durumu iyi.'])
           [(floor(pg_temp.seed_random(n, 'visit') * 10)::int + visit) % 10 + 1]
       END,
       (ARRAY['Vet. Hek. Nil Sönmez', 'Vet. Hek. Ozan Tunç', 'Vet. Hek. Ece Bulut',
              'Vet. Hek. Tuna Işık', 'Vet. Hek. Sibel Oral'])
         [(shelter_id + visit) % 5 + 1]
FROM (
  SELECT sa.*, visit,
         CASE WHEN visit = 0 THEN intake_ago
              ELSE intake_ago - 1 - floor(pg_temp.seed_random(n, 'visit day' || visit)
                                          * (intake_ago - COALESCE(adopted_ago, 0)))::int
         END AS days_ago
  FROM seed_animal sa
  CROSS JOIN generate_series(0, 2) AS visit
  WHERE visit = 0
     OR (intake_ago >= 10 AND pg_temp.seed_random(n, 'has visit' || visit) < 0.4)
) AS visits
WHERE days_ago >= COALESCE(adopted_ago, 0);


-- ---------- Applications and adoptions ----------

-- One row per application. Candidates take turns; the offset keeps two
-- applications for the same animal from landing on the same candidate.
CREATE TEMP TABLE seed_application ON COMMIT DROP AS
WITH adopted AS (
  SELECT n, animal_id, adopted_ago, row_number() OVER (ORDER BY animal_id DESC)::int AS turn
  FROM seed_animal WHERE adopted_ago IS NOT NULL
),
waiting AS (
  SELECT n, animal_id, row_number() OVER (ORDER BY pg_temp.seed_random(n, 'wanted'))::int AS turn
  FROM seed_animal WHERE adopted_ago IS NULL AND intake_ago >= 30
)
-- The application that led to the adoption
SELECT n, animal_id, turn, 'approved' AS status,
       adopted_ago + 1 + floor(pg_temp.seed_random(n, 'wait') * 9)::int AS applied_ago,
       adopted_ago AS decided_ago
FROM adopted
UNION ALL
-- Every second adopted animal had another candidate, rejected with the approval
SELECT n, animal_id, turn + 20, 'rejected',
       adopted_ago + 1 + floor(pg_temp.seed_random(n, 'other wait') * 6)::int, adopted_ago
FROM adopted WHERE turn % 2 = 0
UNION ALL
-- 40 animals have pending applications: one to three candidates each
SELECT n, animal_id, turn + rival * 17, 'pending',
       1 + floor(pg_temp.seed_random(n, 'pending' || rival) * 14)::int, NULL
FROM waiting CROSS JOIN generate_series(0, 2) AS rival
WHERE turn <= 40 AND (rival = 0 OR turn % (rival * 3) = 0)
UNION ALL
-- 25 other animals are still waiting after a rejected application
SELECT n, animal_id, turn - 40, 'rejected',
       12 + floor(pg_temp.seed_random(n, 'rejected') * 12)::int,
       3 + floor(pg_temp.seed_random(n, 'decided') * 8)::int
FROM waiting WHERE turn BETWEEN 41 AND 65;

-- Working hours, never in the future: every application is at least a day old.
INSERT INTO application (user_id, animal_id, status, applied_at, decided_at, note)
SELECT c.user_id, sa.animal_id, sa.status,
       CURRENT_DATE - sa.applied_ago + TIME '09:00' + floor(pg_temp.seed_random(sa.n, 'hour' || sa.turn) * 180) * INTERVAL '1 minute',
       CURRENT_DATE - sa.decided_ago + TIME '13:00' + floor(pg_temp.seed_random(sa.n, 'decision hour') * 240) * INTERVAL '1 minute',
       (ARRAY['Bahçeli bir evim var, ona rahat bir alan sunabilirim.',
              'Daha önce de barınaktan sahiplendim, bakım konusunda deneyimliyim.',
              'Evden çalışıyorum, gün boyu yanında olabilirim.',
              'Çocuklarımla birlikte ona sevgi dolu bir yuva vermek istiyoruz.',
              'Veterinerim eve çok yakın, düzenli kontrollerini yaptırırım.',
              'Uzun zamandır bir dost arıyorum, fotoğrafını görünce çok sevdim.',
              'Geniş bir arazimiz var, diğer hayvanlarımızla iyi anlaşacağını düşünüyorum.',
              NULL])
         [floor(pg_temp.seed_random(sa.n, 'note' || sa.turn) * 8)::int + 1]
FROM seed_application sa
JOIN (SELECT user_id, row_number() OVER (ORDER BY user_id) AS turn, COUNT(*) OVER () AS total
      FROM app_user WHERE role = 'candidate') AS c
  ON c.turn = (sa.turn - 1) % c.total + 1
ORDER BY 4, sa.animal_id;

UPDATE shelter sh
SET current_count = (SELECT COUNT(*) FROM animal a
                     WHERE a.shelter_id = sh.shelter_id AND a.status = 'in_shelter');

-- One shelter is exactly full, so the capacity trigger (Req 12, T2) can be
-- shown from the interface by adding an animal there.
UPDATE shelter SET capacity = current_count WHERE name = 'Karadeniz Pati Barınağı';

-- Occupancy right after each adoption (percent): the animals that had arrived
-- by then and had not left yet, divided by the capacity.
INSERT INTO adoption (application_id, adopted_at, occupancy_rate_after)
SELECT ap.application_id, ap.decided_at,
       ROUND(100.0 * (SELECT COUNT(*)
                      FROM animal other
                      LEFT JOIN application other_ap ON other_ap.animal_id = other.animal_id
                                                    AND other_ap.status = 'approved'
                      WHERE other.shelter_id = a.shelter_id
                        AND other.intake_date <= ap.decided_at::date
                        AND (other_ap.decided_at IS NULL OR other_ap.decided_at > ap.decided_at))
             / sh.capacity, 1)
FROM application ap
JOIN animal a   ON a.animal_id = ap.animal_id
JOIN shelter sh ON sh.shelter_id = a.shelter_id
WHERE ap.status = 'approved'
ORDER BY ap.decided_at, ap.application_id;


-- ---------- Checks: nothing is loaded if the data contradicts itself ----------

DO $$
DECLARE
  v_table TEXT;
  v_count INTEGER;
BEGIN
  FOREACH v_table IN ARRAY ARRAY['shelter', 'species', 'animal', 'health_record', 'vaccine',
                                 'animal_vaccine', 'app_user', 'application', 'adoption'] LOOP
    EXECUTE format('SELECT COUNT(*) FROM %I', v_table) INTO v_count;
    ASSERT v_count >= 10, format('%s has only %s rows', v_table, v_count);   -- Req 1
  END LOOP;

  ASSERT (SELECT COUNT(*) FROM animal) = 600, 'every plan row must become one animal';
  ASSERT NOT EXISTS (SELECT 1 FROM shelter WHERE current_count > capacity),
    'a shelter holds more animals than its capacity';
  ASSERT EXISTS (SELECT 1 FROM shelter WHERE current_count = capacity), 'one shelter must be full';
  ASSERT NOT EXISTS (
    SELECT 1 FROM animal a
    WHERE (a.status = 'adopted')
       <> ((SELECT COUNT(*) FROM application ap WHERE ap.animal_id = a.animal_id AND ap.status = 'approved') = 1)),
    'adopted animals and approved applications do not match';
  ASSERT NOT EXISTS (
    SELECT 1 FROM application ap LEFT JOIN adoption ad ON ad.application_id = ap.application_id
    WHERE (ap.status = 'approved') <> (ad.adoption_id IS NOT NULL)),
    'approved applications and adoptions do not match';
  ASSERT NOT EXISTS (
    SELECT 1 FROM application ap JOIN animal a ON a.animal_id = ap.animal_id
    WHERE ap.status = 'pending' AND a.status = 'adopted'),
    'an adopted animal still has a pending application';
  ASSERT NOT EXISTS (
    SELECT 1 FROM application
    WHERE (status = 'pending') <> (decided_at IS NULL) OR decided_at < applied_at),
    'decision dates are wrong';
END;
$$;

ALTER TABLE animal ENABLE TRIGGER USER;
ALTER TABLE application ENABLE TRIGGER USER;

COMMIT;

-- Fresh statistics, so the planner picks the index right away (Req 7).
ANALYZE;
